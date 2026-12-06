/**
 * The write model. Whole-document saves, as the editors work: the page edits a copy and Save sends the document;
 * the server validates it (the shared rules, authoritative), applies it in one transaction, bumps the revision, leaves
 * an audit row, and answers with the recomputed derived data.
 *
 *   saveSecurities   replace-set of a cap table version's securities
 *   saveOwnership    replace-set of its paired Fund Ownership positions
 *   cloneVersion     Save as New Version (P4): a copy under a new key; the original is untouched
 *
 * Rules: a save quotes the revision it read; a stale one is `conflict` and changes nothing. Validation reports, it
 * never corrects (P7). Blank fields are allowed (a new column is "not entered", P5). Status locks are off
 * (domain-logic §8, §12 VERIFY); a role that may not edit is `forbidden`.
 */
import {
  can, fail, ok, SECURITY_TYPES, transactionDateIssue,
  type CapTableDto, type CloneVersionBody, type CloneVersionDto, type Principal, type Result, type SavePositionsBody,
  type SaveSecuritiesBody, type SecurityEdit,
} from '../../../core/build/index.js';
import type { Db } from '../db.js';
import { uidOf } from '../uid.js';
import { audit } from './audit.js';
import { capTable } from './company.js';
import { company, targetOf, type CompanyRow } from './data.js';
import { capTableRow, financialRow, latestMeasurement, resolveContext, type CtRow } from './versions.js';

type Row = Record<string, string | number | null>;
type Fields = Record<string, string[]>;

function writable(db: Db, p: Principal, companyId: string): Result<CompanyRow> {
  const c = company(db, p, companyId);
  if (!c.ok) return c;
  if (!can(p, 'edit', targetOf(c.data))) return fail('forbidden', 'You have view-only access to this company.');
  return ok(c.data);
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isIso = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));
const add = (f: Fields, key: string, msg: string) => { (f[key] ??= []).push(msg); };
const invalid = (f: Fields) => fail('validation', 'The change is not valid.', f);

/** One transaction: all of it or none of it. */
function atomic<T>(db: Db, fn: () => T): Result<T> {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return ok(r);
  } catch (e) {
    db.exec('ROLLBACK');
    return fail('server', `The change could not be saved: ${(e as Error).message}`);
  }
}

function insertRow(db: Db, table: string, row: Row): void {
  const cols = Object.keys(row);
  db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...cols.map((c) => row[c] ?? null));
}

const staleMessage = (ct: CtRow, saved: number) =>
  `The cap table changed since you opened it (it is now revision ${ct.revision}; you saved from ${saved}). Reload to see the current version.`;

/* ---------------------------------------------------------------- securities -- */

const COLUMN: Record<string, string> = {
  name: 'name', type: 'type', investmentDate: 'investment_date', shares: 'shares', conversionRate: 'conversion_rate',
  originalIssuePrice: 'original_issue_price', liquidationMultiple: 'liquidation_multiple', strike: 'strike', seniority: 'seniority',
  participating: 'participating', participationCap: 'participation_cap', dividendRate: 'dividend_rate', dividendPeriods: 'dividend_periods', dividendPik: 'dividend_pik',
};

function validateSecurities(list: readonly SecurityEdit[], storedIds: ReadonlySet<string>, measurement: string): Fields {
  const f: Fields = {};
  const seen = new Map<string, number>();
  list.forEach((s, i) => {
    const at = (k: string) => `securities[${i}].${k}`;
    if (typeof s?.name !== 'string' || s.name.trim() === '') add(f, at('name'), 'Name is required.');
    else {
      const key = s.name.trim().toLowerCase();
      if (seen.has(key)) add(f, at('name'), `Another security is already named "${s.name.trim()}".`);
      seen.set(key, i);
    }
    if (!(SECURITY_TYPES as readonly string[]).includes(s?.type as string)) add(f, at('type'), `Type must be one of: ${SECURITY_TYPES.join(', ')}.`);
    if (s.id !== undefined && !storedIds.has(s.id)) add(f, at('id'), 'This security is not part of this cap table version.');
    const nonNeg = (k: keyof SecurityEdit, label: string) => {
      const v = s[k];
      if (v !== undefined && v !== null && !(isNum(v) && v >= 0)) add(f, at(k), `${label} must be a number of 0 or more.`);
    };
    nonNeg('shares', 'Shares'); nonNeg('originalIssuePrice', 'Original issue price'); nonNeg('strike', 'Strike price'); nonNeg('participationCap', 'Participation cap');
    for (const [k, label] of [['conversionRate', 'Conversion rate'], ['liquidationMultiple', 'Liquidation multiple']] as const) {
      const v = s[k];
      if (v !== undefined && !(isNum(v) && v > 0)) add(f, at(k), `${label} must be a number above 0.`);
    }
    if (s.dividendRate !== undefined && s.dividendRate !== null && !(isNum(s.dividendRate) && s.dividendRate >= 0 && s.dividendRate <= 1)) add(f, at('dividendRate'), 'Dividend rate must be between 0 and 1 (a fraction).');
    for (const k of ['dividendPeriods', 'seniority'] as const) {
      const v = s[k];
      if (v !== undefined && v !== null && !(Number.isInteger(v) && (v as number) >= 1)) add(f, at(k), `${k === 'seniority' ? 'Seniority' : 'Compounding periods'} must be a whole number of 1 or more.`);
    }
    if (s.investmentDate !== undefined && s.investmentDate !== null) {
      if (!isIso(s.investmentDate)) add(f, at('investmentDate'), 'Enter the date as YYYY-MM-DD.');
      else { const m = transactionDateIssue(s.investmentDate, measurement); if (m) add(f, at('investmentDate'), 'The investment date is after the measurement date.'); }
    }
  });
  void storedIds;
  return f;
}

export function saveSecurities(db: Db, p: Principal, companyId: string, ctKey: string, body: SaveSecuritiesBody): Result<CapTableDto> {
  const c = writable(db, p, companyId);
  if (!c.ok) return c;
  if (!isNum(body?.revision) || !Array.isArray(body?.securities)) return invalid({ body: ['Send { revision, securities: [...] }.'] });
  const ctx = resolveContext(db, companyId, { measurement: body.measurement, capTable: ctKey });
  if (!ctx.ok) return ctx;
  const { capTable: ct, measurement } = ctx.data;
  if (body.revision !== ct.revision) return fail('conflict', staleMessage(ct, body.revision));

  const stored = db.prepare('SELECT id, name FROM securities WHERE cap_table_version_uid = ?').all(ct.uid) as unknown as Array<{ id: string; name: string }>;
  const storedIds = new Set(stored.map((s) => s.id));
  const fields = validateSecurities(body.securities, storedIds, measurement);

  // A security that others point to cannot just disappear: positions must go first.
  const kept = new Set(body.securities.map((s) => s.id).filter((x): x is string => typeof x === 'string'));
  for (const gone of stored.filter((s) => !kept.has(s.id))) {
    const used = db.prepare('SELECT COUNT(*) AS n FROM fund_ownership WHERE cap_table_version_uid = ? AND security_id = ?').get(ct.uid, gone.id) as { n: number };
    if (used.n > 0) add(fields, 'securities', `"${gone.name}" has fund ownership positions. Remove them before removing the security.`);
  }
  if (Object.keys(fields).length) return invalid(fields);

  const done = atomic(db, () => {
    for (const gone of stored.filter((s) => !kept.has(s.id))) db.prepare('DELETE FROM securities WHERE id = ?').run(gone.id);
    body.securities.forEach((s, i) => {
      const sent = Object.entries(s).filter(([k, v]) => k in COLUMN && v !== undefined) as Array<[string, unknown]>;
      const values = (k: string, v: unknown) => (typeof v === 'boolean' ? (v ? 1 : 0) : v === undefined ? null : v) as string | number | null;
      if (s.id !== undefined) {
        const sets = sent.map(([k]) => `${COLUMN[k]} = ?`);
        db.prepare(`UPDATE securities SET ${[...sets, 'position = ?'].join(', ')} WHERE id = ?`).run(...sent.map(([k, v]) => values(k, v)), i, s.id);
      } else {
        let n = stored.length + i + 1;
        while (db.prepare('SELECT 1 FROM securities WHERE id = ?').get(`${companyId}-${ct.key}-s${n}`)) n++;
        const row: Row = {
          id: `${companyId}-${ct.key}-s${n}`, company_id: companyId, cap_table_version_uid: ct.uid, position: i,
          conversion_rate: 1, liquidation_multiple: 1, participating: 0, dividend_pik: 0,
        };
        for (const [k, v] of sent) row[COLUMN[k]!] = values(k, v);
        insertRow(db, 'securities', row);
      }
    });
    db.prepare('UPDATE cap_table_versions SET revision = revision + 1 WHERE uid = ?').run(ct.uid);
    audit(db, p, companyId, 'Edited', `cap table "${ct.name}"`);
  });
  if (!done.ok) return done;
  return capTable(db, p, companyId, { measurement, capTable: ct.key });
}

/* ----------------------------------------------------------------- ownership -- */

export function saveOwnership(db: Db, p: Principal, companyId: string, ctKey: string, body: SavePositionsBody): Result<CapTableDto> {
  const c = writable(db, p, companyId);
  if (!c.ok) return c;
  if (!isNum(body?.revision) || !Array.isArray(body?.positions)) return invalid({ body: ['Send { revision, positions: [...] }.'] });
  const ctx = resolveContext(db, companyId, { measurement: body.measurement, capTable: ctKey });
  if (!ctx.ok) return ctx;
  const { capTable: ct, measurement } = ctx.data;
  if (body.revision !== ct.revision) return fail('conflict', staleMessage(ct, body.revision));

  const secs = new Map((db.prepare('SELECT id, shares FROM securities WHERE cap_table_version_uid = ?').all(ct.uid) as unknown as Array<{ id: string; shares: number | null }>).map((s) => [s.id, s.shares]));
  const funds = new Set((db.prepare('SELECT id FROM funds').all() as unknown as Array<{ id: string }>).map((f) => f.id));
  const f: Fields = {};
  const pairs = new Set<string>();
  body.positions.forEach((q, i) => {
    const at = (k: string) => `positions[${i}].${k}`;
    if (!secs.has(q?.securityId)) add(f, at('securityId'), 'This security is not part of the paired cap table.');
    if (!funds.has(q?.fundId)) add(f, at('fundId'), 'This fund does not exist.');
    const pair = `${q?.fundId}|${q?.securityId}`;
    if (pairs.has(pair)) add(f, at('securityId'), 'This fund already has a position in this security.');
    pairs.add(pair);
    if (!(isNum(q?.shares) && q.shares >= 0)) add(f, at('shares'), 'Shares must be a number of 0 or more.');
    else {
      const have = secs.get(q.securityId);
      if (have !== undefined && have !== null && q.shares > have) add(f, at('shares'), `The fund cannot hold more than the ${have.toLocaleString('en-US')} shares outstanding.`);
    }
    if (!(isNum(q?.invested) && q.invested >= 0)) add(f, at('invested'), 'Invested capital must be a number of 0 or more.');
    if (!isIso(q?.investedOn)) add(f, at('investedOn'), 'Enter the date as YYYY-MM-DD.');
    else if (transactionDateIssue(q.investedOn, measurement)) add(f, at('investedOn'), 'The transaction date is after the measurement date.');
  });
  if (Object.keys(f).length) return invalid(f);

  const done = atomic(db, () => {
    db.prepare('DELETE FROM fund_ownership WHERE cap_table_version_uid = ?').run(ct.uid);
    for (const q of body.positions) {
      insertRow(db, 'fund_ownership', { company_id: companyId, cap_table_version_uid: ct.uid, fund_id: q.fundId, security_id: q.securityId, shares: q.shares, invested: q.invested, invested_on: q.investedOn });
    }
    db.prepare('UPDATE cap_table_versions SET revision = revision + 1 WHERE uid = ?').run(ct.uid);
    audit(db, p, companyId, 'Edited', `fund ownership "${ct.ownership_name}"`);
  });
  if (!done.ok) return done;
  return capTable(db, p, companyId, { measurement, capTable: ct.key });
}

/* --------------------------------------------------------------------- clone -- */

const KINDS = ['capTable', 'financial', 'valuation'] as const;
const KIND_LABEL = { capTable: 'cap table', financial: 'financial statement', valuation: 'valuation' } as const;

export function cloneVersion(db: Db, p: Principal, companyId: string, body: CloneVersionBody): Result<CloneVersionDto> {
  const c = writable(db, p, companyId);
  if (!c.ok) return c;
  const f: Fields = {};
  if (!(KINDS as readonly string[]).includes(body?.kind)) add(f, 'kind', `Kind must be one of: ${KINDS.join(', ')}.`);
  if (typeof body?.name !== 'string' || body.name.trim() === '') add(f, 'name', 'Name is required.');
  if (typeof body?.fromKey !== 'string' || body.fromKey === '') add(f, 'fromKey', 'Say which version to copy.');
  if (Object.keys(f).length) return invalid(f);
  const name = body.name.trim();
  const measurement = body.measurement ?? latestMeasurement(db, companyId);
  if (!measurement || !db.prepare('SELECT 1 FROM measurements WHERE company_id = ? AND date = ?').get(companyId, measurement)) return fail('not-found', 'That measurement does not exist for this company.');
  const taken = (sql: string) => (db.prepare(sql).all(companyId, measurement) as unknown as Array<{ name: string }>).some((r) => r.name.toLowerCase() === name.toLowerCase());
  const nextKey = (prefix: string, sql: string) => {
    const keys = new Set((db.prepare(sql).all(companyId, measurement) as unknown as Array<{ key: string }>).map((r) => r.key));
    let n = keys.size + 1;
    while (keys.has(`${prefix}-${n}`)) n++;
    return `${prefix}-${n}`;
  };

  if (body.kind === 'capTable') {
    const from = capTableRow(db, companyId, measurement, body.fromKey);
    if (!from) return fail('not-found', 'That cap table version does not exist.');
    if (taken('SELECT name FROM cap_table_versions WHERE company_id = ? AND measurement_date = ?')) return invalid({ name: ['A cap table version with this name already exists.'] });
    const key = nextKey('ct', 'SELECT key FROM cap_table_versions WHERE company_id = ? AND measurement_date = ?');
    const uid = uidOf(companyId, measurement, key);
    const ownership = { key: `own-${key}`, name: `${name} Fund Ownership` };
    const r = atomic(db, () => {
      insertRow(db, 'cap_table_versions', { uid, company_id: companyId, measurement_date: measurement, key, name, scenario: from.scenario, ownership_key: ownership.key, ownership_name: ownership.name, revision: 1 });
      const map = new Map<string, string>();
      (db.prepare('SELECT * FROM securities WHERE cap_table_version_uid = ? ORDER BY position').all(from.uid) as unknown as Row[]).forEach((s, i) => {
        const id = `${companyId}-${key}-s${i + 1}`;
        map.set(s.id as string, id);
        insertRow(db, 'securities', { ...s, id, cap_table_version_uid: uid });
      });
      for (const o of db.prepare('SELECT * FROM fund_ownership WHERE cap_table_version_uid = ?').all(from.uid) as unknown as Row[]) {
        insertRow(db, 'fund_ownership', { ...o, cap_table_version_uid: uid, security_id: map.get(o.security_id as string)! });
      }
      audit(db, p, companyId, 'Created', `cap table version "${name}"`);
      return { kind: body.kind, key, name, ownership } satisfies CloneVersionDto;
    });
    return r;
  }

  if (body.kind === 'financial') {
    const from = financialRow(db, companyId, measurement, body.fromKey);
    if (!from) return fail('not-found', 'That financial version does not exist.');
    if (taken('SELECT name FROM financial_versions WHERE company_id = ? AND measurement_date = ?')) return invalid({ name: ['A financial version with this name already exists.'] });
    const key = nextKey('fin', 'SELECT key FROM financial_versions WHERE company_id = ? AND measurement_date = ?');
    const uid = uidOf(companyId, measurement, key);
    return atomic(db, () => {
      insertRow(db, 'financial_versions', { uid, company_id: companyId, measurement_date: measurement, key, name, scenario: from.scenario });
      (db.prepare('SELECT * FROM financial_periods WHERE financial_version_uid = ? ORDER BY period_end, kind').all(from.uid) as unknown as Row[]).forEach((r, i) => {
        insertRow(db, 'financial_periods', { ...r, id: `${companyId}-${key}-p${i + 1}`, financial_version_uid: uid });
      });
      audit(db, p, companyId, 'Created', `financial statement version "${name}"`);
      return { kind: body.kind, key, name } satisfies CloneVersionDto;
    });
  }

  // valuation: a copy starts as an unpublished draft (INFER), with its own approaches, comparables, scenarios and weights.
  const from = db.prepare('SELECT * FROM valuations WHERE id = ? AND company_id = ? AND measurement_date = ?').get(body.fromKey, companyId, measurement) as Row | undefined;
  if (!from) return fail('not-found', 'That valuation does not exist.');
  if (taken('SELECT name FROM valuations WHERE company_id = ? AND measurement_date = ?')) return invalid({ name: ['A valuation with this name already exists.'] });
  let n = (db.prepare('SELECT COUNT(*) AS n FROM valuations WHERE company_id = ?').get(companyId) as { n: number }).n + 1;
  while (db.prepare('SELECT 1 FROM valuations WHERE id = ?').get(`${companyId}-val-${n}`)) n++;
  const vid = `${companyId}-val-${n}`;
  return atomic(db, () => {
    insertRow(db, 'valuations', { ...from, id: vid, name, status: 'draft' });
    const aMap = new Map<string, string>();
    (db.prepare('SELECT * FROM approaches WHERE valuation_id = ? ORDER BY position').all(from.id as string) as unknown as Row[]).forEach((a, i) => {
      const id = `${vid}-a${i + 1}`;
      aMap.set(a.id as string, id);
      insertRow(db, 'approaches', { ...a, id, valuation_id: vid });
      (db.prepare('SELECT * FROM comps WHERE approach_id = ? ORDER BY position').all(a.id as string) as unknown as Row[]).forEach((cp, j) => {
        insertRow(db, 'comps', { ...cp, id: `${id}-c${j + 1}`, approach_id: id });
      });
    });
    (db.prepare('SELECT * FROM scenarios WHERE valuation_id = ? ORDER BY position').all(from.id as string) as unknown as Row[]).forEach((s, i) => {
      const sid = `${vid}-s${i + 1}`;
      insertRow(db, 'scenarios', { ...s, id: sid, valuation_id: vid });
      for (const w of db.prepare('SELECT * FROM scenario_weights WHERE scenario_id = ?').all(s.id as string) as unknown as Row[]) {
        insertRow(db, 'scenario_weights', { ...w, scenario_id: sid, approach_id: aMap.get(w.approach_id as string)! });
      }
    });
    audit(db, p, companyId, 'Created', `valuation version "${name}"`);
    return { kind: body.kind, key: vid, name } satisfies CloneVersionDto;
  });
}
