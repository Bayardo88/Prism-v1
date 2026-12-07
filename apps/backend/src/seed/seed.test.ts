import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { openMemory, type Db } from '../db.js';
import { seed } from '../seed.js';
import { handle } from '../api/handler.js';

const here = dirname(fileURLToPath(import.meta.url));
interface Rec { id: string; status: string; securities: number; invested: number; ownershipPct: number; equityValue: number; valuationStatus: string; fundId: string; dailyNav: boolean; asOf: string }
const records = (JSON.parse(readFileSync(join(here, '..', '..', '..', 'product', 'db', 'companies.json'), 'utf8')) as { companies: Rec[] }).companies;

let db: Db;
beforeAll(() => { db = openMemory(); seed(db); });
const all = <T,>(sql: string, ...args: (string | number)[]) => db.prepare(sql).all(...args) as unknown as T[];
const one = <T,>(sql: string, ...args: (string | number)[]) => db.prepare(sql).get(...args) as unknown as T;
/** A company's Primary versions of its latest measurement. */
const fin = (r: Rec) => `${r.id}|${r.asOf}|fin-primary`;
const ct = (r: Rec) => `${r.id}|${r.asOf}|ct-primary`;

describe('seed: every company has the data its screens need', () => {
  it('seeds all 200 companies, 5 funds and 8 users', () => {
    expect(one<{ n: number }>('SELECT COUNT(*) AS n FROM companies').n).toBe(200);
    expect(one<{ n: number }>('SELECT COUNT(*) AS n FROM funds').n).toBe(5);
    expect(one<{ n: number }>('SELECT COUNT(*) AS n FROM users').n).toBe(8);
  });

  it('every company has two actual years, an LTM, an NTM and five projected years, with no blank statement cell', () => {
    for (const r of records) {
      const rows = all<Record<string, unknown>>('SELECT * FROM financial_periods WHERE financial_version_uid = ?', fin(r));
      expect(rows.filter((p) => p.kind === 'FY' && p.is_projection === 0), r.id).toHaveLength(2);
      expect(rows.filter((p) => p.kind === 'LTM'), r.id).toHaveLength(1);
      expect(rows.filter((p) => p.kind === 'NTM'), r.id).toHaveLength(1);
      expect(rows.filter((p) => p.kind === 'FY' && p.is_projection === 1), r.id).toHaveLength(5);
      for (const p of rows) for (const [k, v] of Object.entries(p)) {
        if (['id', 'company_id', 'kind', 'period_end', 'financial_version_uid'].includes(k)) continue;
        expect(typeof v === 'number' && Number.isFinite(v), `${r.id} ${p.kind} ${p.period_end} ${k}`).toBe(true);
      }
    }
  });

  it('the LTM revenue and EBITDA match the company record', () => {
    for (const r of records.slice(0, 200)) {
      const ltm = one<{ revenue: number; cost_of_sales: number; operating_expenses: number }>('SELECT * FROM financial_periods WHERE financial_version_uid = ? AND kind = ?', fin(r), 'LTM');
      expect(ltm.revenue).toBeGreaterThan(0);
      const rec = JSON.parse(one<{ record: string }>('SELECT record FROM companies WHERE id = ?', r.id).record) as { revenueLtm: number; ebitdaLtm: number };
      expect(Math.abs(ltm.revenue - rec.revenueLtm) / rec.revenueLtm, r.id).toBeLessThan(1e-6);
      expect(Math.abs(ltm.revenue - ltm.cost_of_sales - ltm.operating_expenses - rec.ebitdaLtm) / Math.abs(rec.revenueLtm), r.id).toBeLessThan(1e-4);
    }
  });

  it('every company has exactly the number of securities its record says, all with shares', () => {
    for (const r of records) {
      const secs = all<{ shares: number | null; type: string }>('SELECT shares, type FROM securities WHERE cap_table_version_uid = ?', ct(r));
      expect(secs, r.id).toHaveLength(r.securities);
      for (const s of secs) expect(s.shares !== null && s.shares > 0, `${r.id} ${s.type}`).toBe(true);
      expect(secs.some((s) => s.type === 'common'), r.id).toBe(true);
      expect(secs.some((s) => s.type === 'preferred'), r.id).toBe(true);
    }
  });

  it('fund ownership: no fund holds more than a security has, funds together hold at most 100%, and the record\'s fund holds its recorded percentage', () => {
    for (const r of records) {
      const secs = all<{ id: string; shares: number; type: string; conversion_rate: number }>('SELECT id, shares, type, conversion_rate FROM securities WHERE cap_table_version_uid = ?', ct(r));
      const fd = secs.reduce((t, s) => t + s.shares * (s.type === 'preferred' || s.type === 'warrant' ? s.conversion_rate : 1), 0);
      const own = all<{ fund_id: string; security_id: string; shares: number; invested: number }>('SELECT * FROM fund_ownership WHERE cap_table_version_uid = ?', ct(r));
      expect(own.length, r.id).toBeGreaterThan(0);
      let total = 0;
      let main = 0;
      let invested = 0;
      for (const o of own) {
        const s = secs.find((x) => x.id === o.security_id)!;
        expect(o.shares, `${r.id} ${o.security_id}`).toBeLessThanOrEqual(s.shares);
        expect(o.invested).toBeGreaterThan(0);
        const conv = s.type === 'preferred' ? s.conversion_rate : 1;
        total += o.shares * conv;
        if (o.fund_id === r.fundId) { main += o.shares * conv; invested += o.invested; }
      }
      expect(total / fd, r.id).toBeLessThanOrEqual(1);
      expect(Math.abs(main / fd - r.ownershipPct / 100), r.id).toBeLessThan(0.002);
      expect(Math.abs(invested - r.invested), r.id).toBeLessThan(1);
    }
  });

  it('active companies have a valuation whose weights and probabilities total 100%; exited and written-off ones have none', () => {
    for (const r of records) {
      const vals = all<{ id: string; status: string }>('SELECT id, status FROM valuations WHERE company_id = ?', r.id);
      if (r.status !== 'active' || r.id === 'abc-co') { expect(vals, r.id).toHaveLength(0); continue; }
      expect(vals, r.id).toHaveLength(1);
      expect(vals[0]!.status, r.id).toBe(r.valuationStatus);
      const probs = one<{ t: number }>('SELECT SUM(probability) AS t FROM scenarios WHERE valuation_id = ?', vals[0]!.id).t;
      expect(Math.abs(probs - 1), r.id).toBeLessThan(1e-9);
      for (const s of all<{ id: string }>('SELECT id FROM scenarios WHERE valuation_id = ?', vals[0]!.id)) {
        const t = one<{ t: number }>(
          'SELECT SUM(w.weight) AS t FROM scenario_weights w JOIN approaches a ON a.id = w.approach_id WHERE w.scenario_id = ? AND a.calibrated = 0', s.id,
        ).t;
        expect(Math.abs(t - 1), `${r.id} ${s.id}`).toBeLessThan(1e-9);
      }
    }
    // 200 companies: 186 active, one of them (ABC Co, the frame) deliberately has no valuation.
    expect(one<{ n: number }>('SELECT COUNT(*) AS n FROM valuations').n).toBe(185);
  });

  it('the engine\'s weighted equity equals each active company\'s recorded equity value (the record is the independent oracle)', () => {
    let checked = 0;
    for (const r of records.filter((x) => x.status === 'active' && x.id !== 'abc-co')) {
      const res = handle(db, { method: 'GET', path: `/api/companies/${r.id}/valuation-summary`, headers: {} });
      expect(res.status, r.id).toBe(200);
      const w = (res.body as { weightedEquity: { kind: string; value: number }; issues: unknown[] });
      expect(w.issues, r.id).toEqual([]);
      expect(w.weightedEquity.kind, r.id).toBe('value');
      expect(Math.abs(w.weightedEquity.value - r.equityValue) / r.equityValue, r.id).toBeLessThan(1e-6);
      checked++;
    }
    expect(checked).toBe(185);
  });

  it('exercises each approach type: comps, transactions, DCF, external and a calibrated backsolve reference', () => {
    const types = all<{ type: string; n: number }>('SELECT type, COUNT(*) AS n FROM approaches GROUP BY type');
    const n = Object.fromEntries(types.map((t) => [t.type, t.n]));
    for (const t of ['gpc', 'ma-comps', 'transaction-comps', 'dcf', 'external', 'backsolve']) expect(n[t], t).toBeGreaterThan(5);
    expect(one<{ n: number }>('SELECT COUNT(*) AS n FROM approaches WHERE type = ? AND calibrated = 0', 'backsolve').n).toBe(0);
  });

  it('every comparable row has revenue and an EV, and every comparable approach has a peer set', () => {
    for (const a of all<{ id: string; type: string }>("SELECT id, type FROM approaches WHERE type IN ('gpc','ma-comps','transaction-comps')")) {
      const comps = all<{ ev: number; revenue: number; enabled: number }>('SELECT ev, revenue, enabled FROM comps WHERE approach_id = ?', a.id);
      expect(comps.length, a.id).toBeGreaterThanOrEqual(6);
      expect(comps.filter((c) => c.enabled === 1).length, a.id).toBeGreaterThanOrEqual(5);
      for (const c of comps) { expect(c.revenue).toBeGreaterThan(0); expect(c.ev).toBeGreaterThan(0); }
    }
  });

  it('every company has documents and an audit trail; daily-NAV companies have 30 weekdays of NAV', () => {
    for (const r of records) {
      expect(one<{ n: number }>('SELECT COUNT(*) AS n FROM documents WHERE company_id = ?', r.id).n, r.id).toBeGreaterThanOrEqual(3);
      expect(one<{ n: number }>('SELECT COUNT(*) AS n FROM audit_log WHERE company_id = ?', r.id).n, r.id).toBeGreaterThanOrEqual(6);
      const nav = one<{ n: number }>('SELECT COUNT(*) AS n FROM daily_nav WHERE company_id = ?', r.id).n;
      expect(nav, r.id).toBe(r.dailyNav && r.status === 'active' ? 30 : 0);
    }
  });

  it('every optional field is stored where a row has one: strikes, seniority, dividends, participation (rows of one table carry different fields)', () => {
    const n = (sql: string) => one<{ n: number }>(sql).n;
    expect(n("SELECT COUNT(*) AS n FROM securities WHERE type IN ('option','warrant') AND strike IS NULL")).toBe(0);
    expect(n("SELECT COUNT(*) AS n FROM securities WHERE type = 'preferred' AND (seniority IS NULL OR original_issue_price IS NULL)")).toBe(0);
    expect(n("SELECT COUNT(*) AS n FROM securities WHERE type = 'common' AND original_issue_price IS NULL")).toBe(0);
    expect(n('SELECT COUNT(*) AS n FROM securities WHERE dividend_rate IS NOT NULL')).toBeGreaterThan(20);
    expect(n('SELECT COUNT(*) AS n FROM securities WHERE dividend_pik = 1')).toBeGreaterThan(5);
    expect(n('SELECT COUNT(*) AS n FROM securities WHERE dividend_periods IS NOT NULL')).toBeGreaterThan(5);
    expect(n('SELECT COUNT(*) AS n FROM securities WHERE participating = 1')).toBeGreaterThan(10);
    expect(n('SELECT COUNT(*) AS n FROM securities WHERE participation_cap IS NOT NULL')).toBeGreaterThan(3);
    expect(n("SELECT COUNT(*) AS n FROM approaches WHERE type = 'dcf' AND (cost_of_equity IS NULL OR terminal_growth IS NULL OR tax_rate IS NULL)")).toBe(0);
    expect(n("SELECT COUNT(*) AS n FROM approaches WHERE type = 'external' AND entered_ev IS NULL")).toBe(0);
  });

  it('comparable groups cover every sector', () => {
    expect(one<{ n: number }>('SELECT COUNT(*) AS n FROM comp_groups').n).toBe(8);
    expect(one<{ n: number }>('SELECT MIN(c) AS n FROM (SELECT COUNT(*) AS c FROM comp_group_members GROUP BY group_id)').n).toBeGreaterThanOrEqual(2);
  });

  it('stores no infinite or absurd number anywhere in the statements', () => {
    const bad = one<{ n: number }>(
      'SELECT COUNT(*) AS n FROM financial_periods WHERE ABS(revenue) > 1e15 OR ABS(cost_of_sales) > 1e15 OR ABS(operating_expenses) > 1e15 OR ABS(nwc) > 1e15',
    ).n;
    expect(bad).toBe(0);
  });
});

describe('seed: curated and deterministic', () => {
  it('ABC Co keeps its frame: no valuation, so its screen shows "Not calculated"', () => {
    expect(handle(db, { method: 'GET', path: '/api/companies/abc-co/valuation-summary', headers: {} }).status).toBe(404);
  });
  it('Cohesity is the hand-worked example', () => {
    const b = handle(db, { method: 'GET', path: '/api/companies/cohesity/valuation-summary', headers: {} }).body as { approaches: Array<{ enterpriseValue: { value: number } }>; weightedEnterpriseValue: { value: number } };
    expect(b.approaches.map((a) => a.enterpriseValue.value)).toEqual([168_000_000, 160_750_000]);
    expect(b.weightedEnterpriseValue.value).toBe(165_100_000);
  });
  it('two seeds give identical data in every table', () => {
    const other = openMemory();
    seed(other);
    for (const t of ['financial_periods', 'securities', 'fund_ownership', 'approaches', 'comps', 'scenario_weights', 'documents', 'audit_log', 'daily_nav']) {
      const dump = (d: Db) => JSON.stringify(d.prepare(`SELECT * FROM ${t} ORDER BY 1, 2`).all());
      expect(dump(other), t).toBe(dump(db));
    }
  });
});
