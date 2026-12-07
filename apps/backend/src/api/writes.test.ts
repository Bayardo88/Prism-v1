import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openMemory, type Db } from '../db.js';
import { seed } from '../seed.js';
import { handle } from './handler.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const here = dirname(fileURLToPath(import.meta.url));
interface Rec { id: string; status: string; asOf: string }
const records = (JSON.parse(readFileSync(join(here, '..', '..', '..', 'product', 'db', 'companies.json'), 'utf8')) as { companies: Rec[] }).companies;
const val = (v: { kind: string; value?: number }) => (v.kind === 'value' ? v.value! : NaN);

let db: Db;
const call = (method: string, path: string, body?: unknown, principal?: string, query?: Record<string, string>) =>
  handle(db, { method, path, query, body, headers: { 'x-principal': principal } });
const get = (path: string, query?: Record<string, string>, principal?: string) => call('GET', path, undefined, principal, query);
const capTable = (id: string, key?: string) => get(`/api/companies/${id}/cap-table`, key ? { capTable: key } : undefined).body as Any;
const rows = <T,>(sql: string, ...a: (string | number)[]) => db.prepare(sql).all(...a) as unknown as T[];

/** The securities as the editor would send them back, unchanged. */
const asEdits = (dto: Any) => dto.securities.map((s: Any) => ({
  id: s.id, name: s.name, type: s.type, investmentDate: s.investmentDate,
  shares: s.shares.kind === 'value' ? s.shares.value : null, originalIssuePrice: s.originalIssuePrice.kind === 'value' ? s.originalIssuePrice.value : null,
  conversionRate: s.conversionRate,
}));
const putSecurities = (id: string, key: string, dto: Any, securities: unknown[], principal?: string, revision = dto.version.revision) =>
  call('PUT', `/api/companies/${id}/cap-tables/${key}/securities`, { revision, securities }, principal);
const asPositions = (dto: Any) => dto.holdings.map((h: Any) => ({ securityId: h.securityId, fundId: h.fundId, shares: val(h.shares), invested: val(h.invested), investedOn: h.investedOn }));
const putOwnership = (id: string, key: string, dto: Any, positions: unknown[], principal?: string, revision = dto.version.revision) =>
  call('PUT', `/api/companies/${id}/cap-tables/${key}/ownership`, { revision, positions }, principal);
const fieldsOf = (r: Any) => r.body.problem.fields as Record<string, string[]>;

describe('versions (read)', () => {
  beforeAll(() => { db = openMemory(); seed(db); });

  it('every company has one measurement, two financial versions and two cap table versions, each cap table paired with a fund ownership', () => {
    for (const r of records) {
      const v = get(`/api/companies/${r.id}/versions`).body as Any;
      expect(v.measurements, r.id).toEqual([{ date: r.asOf, marketDate: r.asOf }]);
      expect(v.financials.map((x: Any) => x.key), r.id).toEqual(['fin-primary', 'fin-downside']);
      expect(v.capTables.map((x: Any) => [x.key, x.ownership.key, x.revision]), r.id).toEqual([['ct-primary', 'own-primary', 1], ['ct-secondary', 'own-secondary', 1]]);
      expect(v.capTables.map((x: Any) => x.ownership.name)).toEqual(['Primary Fund Ownership', 'Secondary Fund Ownership']);
    }
  });

  it('Downside differs from Primary only in the forecast: actuals are identical, forecast income lines are 80%', () => {
    for (const r of records.filter((_, i) => i % 9 === 0)) {
      const a = (get(`/api/companies/${r.id}/financials`).body as Any).periods;
      const b = (get(`/api/companies/${r.id}/financials`, { financial: 'fin-downside' }).body as Any).periods;
      expect(b.length).toBe(a.length);
      a.forEach((p: Any, i: number) => {
        for (const k of ['revenue', 'costOfSales', 'operatingExpenses']) {
          if (p.isProjection) expect(val(b[i][k]), `${r.id} ${p.periodEnd} ${k}`).toBeCloseTo(val(p[k]) * 0.8, 1);
          else expect(val(b[i][k]), `${r.id} ${p.periodEnd} ${k}`).toBe(val(p[k]));
        }
        if (p.isProjection) expect(val(b[i].ebitda)).toBeCloseTo(val(p.ebitda) * 0.8, 0);
      });
    }
  });

  it('Secondary adds exactly a 10% option pool on the base shares and the same positions', () => {
    for (const r of records.filter((_, i) => i % 7 === 0)) {
      const a = capTable(r.id, 'ct-primary');
      const b = capTable(r.id, 'ct-secondary');
      const total = (d: Any) => d.securities.reduce((t: number, s: Any) => t + val(s.shares), 0);
      expect(total(b) - total(a), r.id).toBe(Math.round(total(a) * 0.1));
      expect(b.holdings.map((h: Any) => val(h.shares)), r.id).toEqual(a.holdings.map((h: Any) => val(h.shares)));
      expect(val(b.totalFullyDiluted), r.id).toBeGreaterThan(val(a.totalFullyDiluted));
    }
  });

  it('BUG-07 analog: switching version returns that version\'s data and says which it is', () => {
    const a = capTable('cohesity');
    const b = capTable('cohesity', 'ct-secondary');
    expect([a.version.key, b.version.key]).toEqual(['ct-primary', 'ct-secondary']);
    expect(b.version.scenario).toBe('option-pool');
    expect(val(b.totalFullyDiluted)).not.toBe(val(a.totalFullyDiluted));
    expect((get('/api/companies/cohesity/financials', { financial: 'fin-downside' }).body as Any).version.key).toBe('fin-downside');
  });

  it('the waterfall follows the cap table version: the pool dilutes the fund\'s ownership by exactly the FD ratio', () => {
    const a = get('/api/companies/cohesity/waterfall').body as Any;
    const b = get('/api/companies/cohesity/waterfall', { capTable: 'ct-secondary' }).body as Any;
    const fa = capTable('cohesity'); const fb = capTable('cohesity', 'ct-secondary');
    expect(b.capTableVersion.key).toBe('ct-secondary');
    expect(val(b.returns[0].ownership)).toBeCloseTo(val(a.returns[0].ownership) * (val(fa.totalFullyDiluted) / val(fb.totalFullyDiluted)), 9);
  });

  it('an unknown measurement, financial or cap table version is not found; a hidden company too', () => {
    expect(get('/api/companies/cohesity/cap-table', { capTable: 'ct-nope' }).status).toBe(404);
    expect(get('/api/companies/cohesity/financials', { financial: 'fin-nope' }).status).toBe(404);
    expect(get('/api/companies/cohesity/cap-table', { measurement: '1999-01-01' }).status).toBe(404);
    expect(get('/api/companies/cohesity/versions', undefined, 'none').status).toBe(404);
    expect(get('/api/companies/nope/versions').status).toBe(404);
  });

  it('valuations still use the Primary financials, so Cohesity\'s weighted equity is unchanged', () => {
    expect(val((get('/api/companies/cohesity/valuation-summary').body as Any).weightedEquity)).toBe(153_100_000);
  });
});

describe('saving securities', () => {
  beforeEach(() => { db = openMemory(); seed(db); });

  it('persists a new security, recomputes, and bumps the revision by exactly one', () => {
    const before = capTable('cohesity');
    const edits = [...asEdits(before), { name: 'Series Z Preferred', type: 'preferred', shares: 1000, originalIssuePrice: 5, conversionRate: 1, investmentDate: '2026-01-01' }];
    const r = putSecurities('cohesity', 'ct-primary', before, edits);
    expect(r.status).toBe(200);
    const after = r.body as Any;
    expect(after.version.revision).toBe(before.version.revision + 1);
    expect(after.securities.map((s: Any) => s.name)).toContain('Series Z Preferred');
    // exactly the new security's 1000 shares (no dividend, 1:1) join the diluted total
    expect(val(after.totalFullyDiluted)).toBe(val(before.totalFullyDiluted) + 1000);
    // and ownership still totals 100%
    expect(after.securities.reduce((t: number, s: Any) => t + val(s.fdOwnership), 0)).toBeCloseTo(1, 9);
    expect(capTable('cohesity').version.revision).toBe(before.version.revision + 1); // and it is what a read now says
  });

  it('keeps the fields an edit does not send', () => {
    const before = rows<Any>("SELECT * FROM securities WHERE cap_table_version_uid = 'cohesity|2026-03-31|ct-primary' AND type = 'preferred' ORDER BY position");
    const dto = capTable('cohesity');
    const sec = dto.securities.find((s: Any) => s.id === before[0].id);
    const edits = asEdits(dto).map((e: Any) => (e.id === before[0].id ? { id: e.id, name: e.name, type: e.type, shares: val(sec.shares) + 7 } : e));
    expect(putSecurities('cohesity', 'ct-primary', dto, edits).status).toBe(200);
    const after = rows<Any>('SELECT * FROM securities WHERE id = ?', before[0].id)[0];
    expect(after.shares).toBe(before[0].shares + 7);
    for (const k of ['original_issue_price', 'conversion_rate', 'seniority', 'participating', 'participation_cap', 'dividend_rate', 'dividend_pik', 'investment_date', 'strike']) {
      expect(after[k], k).toBe(before[0][k]);
    }
  });

  it('removes a security that is not sent, when nothing points at it', () => {
    const dto = capTable('cohesity');
    const unissued = dto.securities.find((s: Any) => s.type === 'unissued-options');
    const r = putSecurities('cohesity', 'ct-primary', dto, asEdits(dto).filter((e: Any) => e.id !== unissued.id));
    expect(r.status).toBe(200);
    expect((r.body as Any).securities.some((s: Any) => s.id === unissued.id)).toBe(false);
  });

  it('refuses to remove a security that has fund ownership positions, and changes nothing', () => {
    const dto = capTable('cohesity');
    const held = dto.holdings[0].securityId;
    const r = putSecurities('cohesity', 'ct-primary', dto, asEdits(dto).filter((e: Any) => e.id !== held));
    expect(r.status).toBe(422);
    expect(fieldsOf(r).securities[0]).toContain('fund ownership positions');
    expect(capTable('cohesity').version.revision).toBe(dto.version.revision);
    expect(capTable('cohesity').securities).toHaveLength(dto.securities.length);
  });

  it('a stale revision is a conflict and changes nothing; the fresh one saves', () => {
    const dto = capTable('cohesity');
    expect(putSecurities('cohesity', 'ct-primary', dto, [...asEdits(dto)]).status).toBe(200); // someone else saves first
    const stale = putSecurities('cohesity', 'ct-primary', dto, [...asEdits(dto), { name: 'Late', type: 'common', shares: 1 }]);
    expect(stale.status).toBe(409);
    expect((stale.body as Any).problem.kind).toBe('conflict');
    expect((stale.body as Any).problem.message).toContain('Reload');
    const now = capTable('cohesity');
    expect(now.securities.map((s: Any) => s.name)).not.toContain('Late');
    expect(putSecurities('cohesity', 'ct-primary', now, [...asEdits(now), { name: 'Late', type: 'common', shares: 1 }]).status).toBe(200);
  });

  it('each rule reports its own field, together, and a failed save leaves no partial change', () => {
    const dto = capTable('cohesity');
    const base = asEdits(dto);
    const dump = () => JSON.stringify(rows('SELECT * FROM securities ORDER BY id')) + JSON.stringify(rows('SELECT uid, revision FROM cap_table_versions ORDER BY uid')) + rows<{ n: number }>('SELECT COUNT(*) AS n FROM audit_log')[0]!.n;
    const before = dump();
    const bad = [
      ...base.slice(0, 1),
      { name: '   ', type: 'common' },
      { name: base[0].name.toUpperCase(), type: 'common' },
      { name: 'Bad type', type: 'equity' },
      { name: 'Negative', type: 'common', shares: -1 },
      { name: 'No conversion', type: 'preferred', conversionRate: 0 },
      { name: 'Future', type: 'preferred', investmentDate: '2099-01-01' },
      { name: 'Format', type: 'preferred', investmentDate: '01/02/2020' },
      { name: 'Dividend', type: 'preferred', dividendRate: 2 },
      { name: 'Rank', type: 'preferred', seniority: 0 },
      { id: 'nope', name: 'Unknown', type: 'common' },
    ];
    const r = putSecurities('cohesity', 'ct-primary', dto, bad);
    expect(r.status).toBe(422);
    const f = fieldsOf(r);
    expect(f['securities[1].name']).toEqual(['Name is required.']);
    expect(f['securities[2].name'][0]).toContain('already named');
    expect(f['securities[3].type'][0]).toContain('Type must be one of');
    expect(f['securities[4].shares'][0]).toContain('0 or more');
    expect(f['securities[5].conversionRate'][0]).toContain('above 0');
    expect(f['securities[6].investmentDate'][0]).toContain('after the measurement date');
    expect(f['securities[7].investmentDate'][0]).toContain('YYYY-MM-DD');
    expect(f['securities[8].dividendRate'][0]).toContain('between 0 and 1');
    expect(f['securities[9].seniority'][0]).toContain('whole number');
    expect(f['securities[10].id'][0]).toContain('not part of this cap table');
    expect(dump()).toBe(before);
  });

  it('a malformed body is a validation problem, not a crash', () => {
    expect(call('PUT', '/api/companies/cohesity/cap-tables/ct-primary/securities', { securities: [] }).status).toBe(422);
    expect(call('PUT', '/api/companies/cohesity/cap-tables/ct-primary/securities', undefined).status).toBe(422);
    expect(call('PUT', '/api/companies/cohesity/cap-tables/ct-nope/securities', { revision: 1, securities: [] }).status).toBe(404);
  });

  it('only an editing role may save; others are refused and nothing changes', () => {
    const dto = capTable('cohesity');
    for (const role of ['auditor', 'full-access-viewer', 'limited-viewer', 'export-viewer', 'document-viewer']) {
      expect(putSecurities('cohesity', 'ct-primary', dto, asEdits(dto), role).status, role).toBe(403);
    }
    expect(putSecurities('cohesity', 'ct-primary', dto, asEdits(dto), 'none').status).toBe(404); // hidden reads as absent
    for (const role of ['analyst', 'fund-admin', 'firm-admin']) {
      const fresh = capTable('cohesity');
      expect(putSecurities('cohesity', 'ct-primary', fresh, asEdits(fresh), role).status, role).toBe(200);
    }
  });

  it('BUG-04 analog: saving the Secondary cap table does not touch Primary', () => {
    const primary = capTable('cohesity');
    const secondary = capTable('cohesity', 'ct-secondary');
    const edits = [...asEdits(secondary), { name: 'Only in secondary', type: 'common', shares: 5 }];
    expect(putSecurities('cohesity', 'ct-secondary', secondary, edits).status).toBe(200);
    expect(JSON.stringify(capTable('cohesity'))).toBe(JSON.stringify(primary));
  });

  it('leaves an audit row naming the user, the action and the version', () => {
    const dto = capTable('cohesity');
    putSecurities('cohesity', 'ct-primary', dto, asEdits(dto), 'analyst');
    const top = (get('/api/companies/cohesity/audit-log').body as Any[])[0];
    expect(top).toMatchObject({ userName: 'Avery Chen', action: 'Edited', entity: 'cap table "Primary Captable"', companyId: 'cohesity' });
    const next = capTable('cohesity');
    putSecurities('cohesity', 'ct-primary', next, asEdits(next), 'firm-admin');
    expect((get('/api/companies/cohesity/audit-log').body as Any[])[0]).toMatchObject({ userName: 'Bayardo V' });
  });

  it('a valuation edit leaves an audit row too', () => {
    call('PATCH', '/api/valuations/cohesity-val-1/approaches/cohesity-gpc', { weight: 0.6 });
    expect((get('/api/companies/cohesity/audit-log').body as Any[])[0]).toMatchObject({ action: 'Edited', entity: 'approach weight' });
  });
});

describe('saving fund ownership', () => {
  beforeEach(() => { db = openMemory(); seed(db); });

  it('replaces the positions, recomputes ownership, and bumps the revision', () => {
    const dto = capTable('cohesity');
    const positions = asPositions(dto).map((p: Any, i: number) => (i === 0 ? { ...p, shares: p.shares - 100 } : p));
    const r = putOwnership('cohesity', 'ct-primary', dto, positions);
    expect(r.status).toBe(200);
    const after = r.body as Any;
    expect(after.version.revision).toBe(dto.version.revision + 1);
    expect(val(after.holdings[0].shares)).toBe(val(dto.holdings[0].shares) - 100);
    expect(val(after.holdings[0].ownership)).toBeLessThan(val(dto.holdings[0].ownership));
    expect((get('/api/companies/cohesity/audit-log').body as Any[])[0]).toMatchObject({ entity: 'fund ownership "Primary Fund Ownership"' });
  });

  it('each rule reports its own field; a failed save changes nothing', () => {
    const dto = capTable('cohesity');
    const p0 = asPositions(dto)[0];
    const sec = dto.securities.find((s: Any) => s.id === p0.securityId);
    const before = JSON.stringify(rows('SELECT * FROM fund_ownership ORDER BY cap_table_version_uid, fund_id, security_id'));
    const r = putOwnership('cohesity', 'ct-primary', dto, [
      { ...p0, shares: val(sec.shares) + 1 },
      { ...p0, investedOn: '2099-01-01' },
      { ...p0, fundId: 'nope' },
      { ...p0, securityId: 'nope' },
      { ...p0, shares: -1, invested: -1, investedOn: 'soon' },
    ]);
    expect(r.status).toBe(422);
    const f = fieldsOf(r);
    expect(f['positions[0].shares'][0]).toContain('cannot hold more');
    expect(f['positions[1].securityId'][0]).toContain('already has a position');
    expect(f['positions[1].investedOn'][0]).toContain('after the measurement date');
    expect(f['positions[2].fundId'][0]).toContain('does not exist');
    expect(f['positions[3].securityId'][0]).toContain('not part of the paired cap table');
    expect(f['positions[4].shares'][0]).toContain('0 or more');
    expect(f['positions[4].invested'][0]).toContain('0 or more');
    expect(f['positions[4].investedOn'][0]).toContain('YYYY-MM-DD');
    expect(JSON.stringify(rows('SELECT * FROM fund_ownership ORDER BY cap_table_version_uid, fund_id, security_id'))).toBe(before);
  });

  it('a stale revision is a conflict; a view-only role is refused', () => {
    const dto = capTable('cohesity');
    expect(putOwnership('cohesity', 'ct-primary', dto, asPositions(dto)).status).toBe(200);
    expect(putOwnership('cohesity', 'ct-primary', dto, asPositions(dto)).status).toBe(409);
    expect(putOwnership('cohesity', 'ct-primary', capTable('cohesity'), [], 'auditor').status).toBe(403);
  });

  it('BUG-04 analog: Primary and Secondary ownership are independent (paired 1:1)', () => {
    const primary = capTable('cohesity');
    const secondary = capTable('cohesity', 'ct-secondary');
    const edited = asPositions(secondary).map((p: Any) => ({ ...p, shares: Math.floor(p.shares / 2) }));
    expect(putOwnership('cohesity', 'ct-secondary', secondary, edited).status).toBe(200);
    expect(JSON.stringify(capTable('cohesity').holdings)).toBe(JSON.stringify(primary.holdings));
    expect(capTable('cohesity').version.revision).toBe(primary.version.revision); // Primary's revision did not move
  });

  it('removing every position is allowed (a version with no holdings), and the ownership reads as none', () => {
    const dto = capTable('cohesity');
    const r = putOwnership('cohesity', 'ct-primary', dto, []);
    expect(r.status).toBe(200);
    expect((r.body as Any).holdings).toEqual([]);
  });
});

describe('Save as New Version', () => {
  beforeEach(() => { db = openMemory(); seed(db); });
  const clone = (body: unknown, principal?: string) => call('POST', '/api/companies/cohesity/versions', body, principal);

  it('clones a cap table with its own paired ownership; the copy equals the original', () => {
    const r = clone({ kind: 'capTable', fromKey: 'ct-primary', name: 'What-if' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ kind: 'capTable', key: 'ct-3', name: 'What-if', ownership: { key: 'own-ct-3', name: 'What-if Fund Ownership' } });
    const a = capTable('cohesity', 'ct-primary');
    const b = capTable('cohesity', 'ct-3');
    expect(b.version.revision).toBe(1);
    expect(b.securities.map((s: Any) => [s.name, val(s.shares), val(s.fullyDiluted)])).toEqual(a.securities.map((s: Any) => [s.name, val(s.shares), val(s.fullyDiluted)]));
    expect(b.holdings.map((h: Any) => [h.fundId, val(h.shares)])).toEqual(a.holdings.map((h: Any) => [h.fundId, val(h.shares)]));
    expect(b.securities.map((s: Any) => s.id).some((id: string) => a.securities.map((x: Any) => x.id).includes(id))).toBe(false); // new ids
    expect((get('/api/companies/cohesity/versions').body as Any).capTables.map((x: Any) => x.key)).toEqual(['ct-primary', 'ct-secondary', 'ct-3']);
  });

  it('P4: editing the copy leaves the original untouched, and the other way round', () => {
    clone({ kind: 'capTable', fromKey: 'ct-primary', name: 'What-if' });
    const original = JSON.stringify(capTable('cohesity', 'ct-primary'));
    const copy = capTable('cohesity', 'ct-3');
    expect(putSecurities('cohesity', 'ct-3', copy, [...asEdits(copy), { name: 'Copy only', type: 'common', shares: 9 }]).status).toBe(200);
    expect(JSON.stringify(capTable('cohesity', 'ct-primary'))).toBe(original);
    expect(putOwnership('cohesity', 'ct-3', capTable('cohesity', 'ct-3'), []).status).toBe(200);
    expect(JSON.stringify(capTable('cohesity', 'ct-primary'))).toBe(original);
  });

  it('clones a financial version: the periods are copied and independent of the source', () => {
    const r = clone({ kind: 'financial', fromKey: 'fin-downside', name: 'Board case' });
    expect(r.body).toMatchObject({ kind: 'financial', key: 'fin-3', name: 'Board case' });
    const a = (get('/api/companies/cohesity/financials', { financial: 'fin-downside' }).body as Any).periods;
    const b = (get('/api/companies/cohesity/financials', { financial: 'fin-3' }).body as Any).periods;
    expect(b.map((p: Any) => val(p.revenue))).toEqual(a.map((p: Any) => val(p.revenue)));
    expect((get('/api/companies/cohesity/financials', { financial: 'fin-3' }).body as Any).version.scenario).toBe('downside');
  });

  it('clones a valuation as a draft with its own approaches and weights, independent of the source', () => {
    const r = clone({ kind: 'valuation', fromKey: 'cohesity-val-1', name: 'Version 2' });
    expect(r.status).toBe(200);
    const newId = (r.body as Any).key;
    expect(newId).toBe('cohesity-val-2');
    const versions = get('/api/companies/cohesity/versions').body as Any;
    expect(versions.valuations.map((v: Any) => [v.id, v.status])).toEqual([['cohesity-val-1', 'final'], [newId, 'draft']]);
    const orig = get('/api/companies/cohesity/valuation-summary').body as Any;
    const approachIds = rows<{ id: string }>('SELECT id FROM approaches WHERE valuation_id = ? ORDER BY position', newId).map((a) => a.id);
    expect(approachIds).toHaveLength(2);
    expect(approachIds.some((id) => orig.approaches.map((a: Any) => a.id).includes(id))).toBe(false);
    // editing the copy's weight does not change the original's
    expect(call('PATCH', `/api/valuations/${newId}/approaches/${approachIds[0]}`, { weight: 0.1 }).status).toBe(200);
    expect(JSON.stringify(get('/api/companies/cohesity/valuation-summary').body)).toBe(JSON.stringify(orig));
    expect(rows<{ n: number }>('SELECT COUNT(*) AS n FROM comps WHERE approach_id IN (SELECT id FROM approaches WHERE valuation_id = ?)', newId)[0]!.n)
      .toBe(rows<{ n: number }>("SELECT COUNT(*) AS n FROM comps WHERE approach_id IN (SELECT id FROM approaches WHERE valuation_id = 'cohesity-val-1')")[0]!.n);
  });

  it('a clone made from a published valuation still starts as a draft', () => {
    db.prepare("UPDATE valuations SET status = 'published' WHERE id = 'cohesity-val-1'").run();
    const r = clone({ kind: 'valuation', fromKey: 'cohesity-val-1', name: 'Next' });
    expect(rows<{ status: string }>('SELECT status FROM valuations WHERE id = ?', (r.body as Any).key)[0]!.status).toBe('draft');
  });

  it('rejects a duplicate name (any case), an empty name, an unknown kind and an unknown source', () => {
    expect(fieldsOf(clone({ kind: 'capTable', fromKey: 'ct-primary', name: 'primary CAPTABLE' })).name[0]).toContain('already exists');
    expect(fieldsOf(clone({ kind: 'financial', fromKey: 'fin-primary', name: 'downside case' })).name[0]).toContain('already exists');
    expect(fieldsOf(clone({ kind: 'valuation', fromKey: 'cohesity-val-1', name: 'Valuation 1' })).name[0]).toContain('already exists');
    expect(fieldsOf(clone({ kind: 'capTable', fromKey: 'ct-primary', name: ' ' })).name).toEqual(['Name is required.']);
    expect(fieldsOf(clone({ kind: 'wat', fromKey: 'x', name: 'n' })).kind[0]).toContain('Kind must be one of');
    expect(clone({ kind: 'capTable', fromKey: 'ct-nope', name: 'n' }).status).toBe(404);
    expect(call('POST', '/api/companies/abc-co/versions', { kind: 'valuation', fromKey: 'abc-co-val-1', name: 'n' }).status).toBe(404);
  });

  it('only an editing role may clone; each clone leaves an audit row', () => {
    expect(clone({ kind: 'capTable', fromKey: 'ct-primary', name: 'X' }, 'auditor').status).toBe(403);
    expect(clone({ kind: 'capTable', fromKey: 'ct-primary', name: 'X' }, 'none').status).toBe(404);
    clone({ kind: 'capTable', fromKey: 'ct-primary', name: 'X' }, 'analyst');
    expect((get('/api/companies/cohesity/audit-log').body as Any[])[0]).toMatchObject({ action: 'Created', entity: 'cap table version "X"' });
  });

  it('a new version\'s key never collides with an existing one', () => {
    for (let i = 0; i < 3; i++) expect(clone({ kind: 'capTable', fromKey: 'ct-primary', name: `v${i}` }).status).toBe(200);
    const keys = (get('/api/companies/cohesity/versions').body as Any).capTables.map((x: Any) => x.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(['ct-primary', 'ct-secondary', 'ct-3', 'ct-4', 'ct-5']);
  });
});
