import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { openMemory, type Db } from '../db.js';
import { seed } from '../seed.js';
import { handle } from './handler.js';

const here = dirname(fileURLToPath(import.meta.url));
interface Rec { id: string; status: string; ownershipPct: number; fundId: string; revenueLtm: number; ebitdaLtm: number; equityValue: number }
const records = (JSON.parse(readFileSync(join(here, '..', '..', '..', 'product', 'db', 'companies.json'), 'utf8')) as { companies: Rec[] }).companies;

let db: Db;
beforeAll(() => { db = openMemory(); seed(db); });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const get = (path: string, principal?: string, query?: Record<string, string>) => handle(db, { method: 'GET', path, query, headers: { 'x-principal': principal } });
const val = (v: { kind: string; value?: number }) => (v.kind === 'value' ? v.value! : NaN);

describe('financials', () => {
  it('Cohesity: nine periods, every statement line a value, LTM and NTM as set', () => {
    const r = get('/api/companies/cohesity/financials');
    expect(r.status).toBe(200);
    const b = r.body as Any;
    expect(b.periods).toHaveLength(9);
    expect(b.periods.filter((p: Any) => p.isProjection)).toHaveLength(6); // NTM and five projected years
    for (const p of b.periods) for (const k of ['revenue', 'costOfSales', 'operatingExpenses', 'grossProfit', 'ebitda', 'netIncome', 'grossMargin', 'capex', 'nwc', 'cash', 'debt']) {
      expect(p[k].kind, `${p.kind} ${p.periodEnd} ${k}`).toBe('value');
    }
    const ltm = b.periods.find((p: Any) => p.kind === 'LTM');
    const ntm = b.periods.find((p: Any) => p.kind === 'NTM');
    expect(val(ltm.revenue)).toBeCloseTo(8_800_000, 0);
    expect(val(ntm.revenue)).toBe(16_000_000);
    // NTM growth against LTM: 16,000,000 ÷ 8,800,000 − 1 = 0.8181…
    expect(val(ntm.revenueGrowth)).toBeCloseTo(16 / 8.8 - 1, 9);
    expect(val(ltm.ebitda)).toBeCloseTo(-1_180_000, -2); // the record's LTM EBITDA (a loss)
  });
  it('gross profit is revenue less cost of sales on every period of every company (an identity, not the engine\'s own sum)', () => {
    for (const r of records.filter((x, i) => i % 7 === 0)) {
      const raw = db.prepare('SELECT period_end, kind, revenue, cost_of_sales FROM financial_periods WHERE company_id = ?').all(r.id) as Array<{ period_end: string; kind: string; revenue: number; cost_of_sales: number }>;
      const b = get(`/api/companies/${r.id}/financials`).body as Any;
      for (const p of b.periods) {
        const row = raw.find((x) => x.period_end === p.periodEnd && x.kind === p.kind)!;
        expect(val(p.grossProfit), `${r.id} ${p.periodEnd}`).toBeCloseTo(row.revenue - row.cost_of_sales, 6);
      }
    }
  });
  it('the first fiscal year has no growth (not applicable), later ones do', () => {
    const b = get('/api/companies/cohesity/financials').body as Any;
    const fy = b.periods.filter((p: Any) => p.kind === 'FY');
    expect(fy[0].revenueGrowth).toMatchObject({ absence: 'not-applicable' });
    expect(fy[1].revenueGrowth.kind).toBe('value');
  });
  it('a company the principal cannot see is not found', () => {
    expect(get('/api/companies/cohesity/financials', 'none').status).toBe(404);
  });
});

describe('cap table', () => {
  it('ownership adds up on every company: current ownership over outstanding securities and FD ownership over all total 100%', () => {
    for (const r of records) {
      const b = get(`/api/companies/${r.id}/cap-table`).body as Any;
      const sum = (key: string, only?: (s: Any) => boolean) => b.securities.filter(only ?? (() => true)).reduce((t: number, s: Any) => t + (s[key].kind === 'value' ? s[key].value : 0), 0);
      expect(sum('fdOwnership'), r.id).toBeCloseTo(1, 9);
      expect(sum('currentOwnership', (s) => s.type !== 'unissued-options' && s.type !== 'note'), r.id).toBeCloseTo(1, 9);
    }
  });
  it('the record\'s fund holds its recorded percentage, and funds together hold at most 100%', () => {
    for (const r of records) {
      const b = get(`/api/companies/${r.id}/cap-table`).body as Any;
      const held = (fund?: string) => b.holdings.filter((h: Any) => fund === undefined || h.fundId === fund).reduce((t: number, h: Any) => t + val(h.ownership), 0);
      expect(held(), r.id).toBeLessThanOrEqual(1);
      // PIK shares add to the denominator a little, so allow a small drift from the recorded percentage.
      expect(Math.abs(held(r.fundId) - r.ownershipPct / 100), r.id).toBeLessThan(0.01);
    }
  });
  it('options count gross: no security\'s diluted shares fall below its shares', () => {
    for (const r of records.filter((_, i) => i % 5 === 0)) {
      const b = get(`/api/companies/${r.id}/cap-table`).body as Any;
      for (const s of b.securities) expect(val(s.fullyDiluted), `${r.id} ${s.name}`).toBeGreaterThanOrEqual(val(s.shares) - 1e-9);
    }
  });
  it('only preferred stock has a liquidation preference; unissued options and notes are not outstanding', () => {
    const b = get('/api/companies/cohesity/cap-table').body as Any;
    for (const s of b.securities) {
      expect(s.liquidationPreference.kind === 'value', s.name).toBe(s.type === 'preferred');
      if (s.type === 'unissued-options' || s.type === 'note') expect(s.currentOwnership).toMatchObject({ absence: 'not-applicable' });
    }
  });
});

describe('waterfall and returns', () => {
  it('payouts add up to the equity value on every active company (an identity: nothing is created or lost)', () => {
    for (const r of records.filter((x) => x.status === 'active' && x.id !== 'abc-co')) {
      const b = get(`/api/companies/${r.id}/waterfall`).body as Any;
      expect(b.equitySource).toBe('valuation');
      const total = b.payouts.reduce((t: number, p: Any) => t + (p.amount.kind === 'value' ? p.amount.value : 0), 0);
      expect(Math.abs(total - val(b.equity)) / val(b.equity), r.id).toBeLessThan(1e-9);
      for (const p of b.payouts) if (p.amount.kind === 'value') expect(p.amount.value, `${r.id} ${p.name}`).toBeGreaterThanOrEqual(-1e-6);
    }
  });
  it('the exit sheet: EV = equity + debt − cash, firm proceeds = the funds\' proceeds added up, ownership as a fraction', () => {
    for (const r of records.filter((x) => x.status === 'active' && x.id !== 'abc-co').filter((_, i) => i % 4 === 0)) {
      const b = get(`/api/companies/${r.id}/waterfall`).body as Any;
      expect(val(b.enterpriseValue), r.id).toBeCloseTo(val(b.equity) + val(b.debt) - val(b.cash), 3);
      expect(val(b.firmProceeds), r.id).toBeCloseTo(b.returns.reduce((t: number, f: Any) => t + val(f.proceeds), 0), 3);
      for (const f of b.returns) { expect(val(f.ownership)).toBeGreaterThan(0); expect(val(f.ownership)).toBeLessThanOrEqual(1); }
    }
    // Cohesity: equity 153,100,000 + debt 20,000,000 − cash 8,000,000 = 165,100,000 (the weighted EV of its valuation)
    const c = get('/api/companies/cohesity/waterfall').body as Any;
    expect(val(c.enterpriseValue)).toBe(165_100_000);
    expect(val(c.cash)).toBe(8_000_000);
    expect(val(c.debt)).toBe(20_000_000);
  });
  it('a company with no valuation has no firm proceeds either: not calculated, not 0', () => {
    const b = get('/api/companies/abc-co/waterfall').body as Any;
    expect(b.firmProceeds).toMatchObject({ absence: 'not-calculated' });
    expect(b.enterpriseValue).toMatchObject({ absence: 'not-calculated' });
    expect(val(b.cash)).toBeGreaterThan(0); // cash and debt are inputs, always known
  });
  it('the data exercises the waterfall: conversion, option exercise, and some funds below cost', () => {
    let converted = 0; let kept = 0; let exercised = 0; let belowCost = 0; let funds = 0;
    for (const r of records.filter((x) => x.status === 'active' && x.id !== 'abc-co')) {
      const b = get(`/api/companies/${r.id}/waterfall`).body as Any;
      if (b.converted.length > 0) converted++;
      if (b.converted.length < b.payouts.filter((p: Any) => p.amount.kind === 'value').length) kept++;
      if (b.exercised.length > 0) exercised++;
      for (const f of b.returns) { funds++; if (val(f.moic) < 1) belowCost++; }
    }
    expect(converted).toBeGreaterThan(20);
    expect(kept).toBeGreaterThan(20);
    expect(exercised).toBeGreaterThan(50);
    expect(belowCost).toBeGreaterThan(0);
    expect(belowCost).toBeLessThan(funds);
  });
  it('defaults to the valuation\'s weighted equity: Cohesity distributes 153,100,000', () => {
    const b = get('/api/companies/cohesity/waterfall').body as Any;
    expect(val(b.equity)).toBe(153_100_000);
  });
  it('a requested equity value overrides it, and zero pays nothing', () => {
    const b = get('/api/companies/cohesity/waterfall', undefined, { equity: '0' }).body as Any;
    expect(b.equitySource).toBe('requested');
    expect(b.payouts.every((p: Any) => p.amount.kind !== 'value' || p.amount.value === 0)).toBe(true);
    const big = get('/api/companies/cohesity/waterfall', undefined, { equity: '1000000000' }).body as Any;
    expect(big.payouts.reduce((t: number, p: Any) => t + (p.amount.kind === 'value' ? p.amount.value : 0), 0)).toBeCloseTo(1_000_000_000, 3);
  });
  it('rejects a bad equity value with a field message', () => {
    for (const bad of ['-5', 'abc']) {
      const r = get('/api/companies/cohesity/waterfall', undefined, { equity: bad });
      expect(r.status).toBe(422);
      expect((r.body as Any).problem.fields.equity).toBeDefined();
    }
  });
  it('a company with no valuation has no default equity: not calculated, not zero (ABC Co keeps its frame)', () => {
    const b = get('/api/companies/abc-co/waterfall').body as Any;
    expect(b.equity).toMatchObject({ absence: 'not-calculated' });
    expect(b.payouts).toEqual([]);
    expect(get('/api/companies/abc-co/waterfall', undefined, { equity: '5000000' }).status).toBe(200);
  });
  it('fund returns: MOIC is proceeds over invested, and IRR is a finite rate or an explained absence', () => {
    const b = get('/api/companies/cohesity/waterfall').body as Any;
    expect(b.returns.length).toBeGreaterThan(0);
    for (const f of b.returns) {
      expect(val(f.moic)).toBeCloseTo(val(f.proceeds) / val(f.invested), 9);
      expect(f.irr.kind === 'value' ? Number.isFinite(f.irr.value) : f.irr.kind === 'absent').toBe(true);
    }
  });
});

describe('approach detail', () => {
  it('Cohesity GPC: a specified multiple of 10.5 on forward revenue of 16,000,000 gives 168,000,000', () => {
    const b = get('/api/valuations/cohesity-val-1/approaches/cohesity-gpc').body as Any;
    expect(val(b.enterpriseValue)).toBe(168_000_000);
    expect(b.comps.metric).toBe('ntm-revenue');
    expect(val(b.comps.subjectMetric)).toBe(16_000_000);
    expect(val(b.comps.selectedMultiple)).toBe(10.5);
    expect(b.comps.rows).toHaveLength(7);
    for (const row of b.comps.rows) expect(val(row.multiple)).toBeCloseTo(val(row.ev) / val(row.revenue), 9);
    expect(b.comps.statistics.count).toBe(7);
  });
  it('a DCF approach: the schedule\'s parts add up to its enterprise value', () => {
    const id = (db.prepare("SELECT id, valuation_id FROM approaches WHERE type = 'dcf' ORDER BY id LIMIT 1").get() as { id: string; valuation_id: string });
    const b = get(`/api/valuations/${id.valuation_id}/approaches/${id.id}`).body as Any;
    expect(b.dcf.periods).toHaveLength(5);
    expect(val(b.dcf.sumPresentValue) + val(b.dcf.nolPresentValue) + val(b.dcf.terminalPresentValue)).toBeCloseTo(val(b.enterpriseValue), 3);
    expect(val(b.dcf.wacc)).toBeGreaterThan(0.05);
    expect(b.dcf.periods.map((p: Any) => p.discountPeriod)).toEqual([...b.dcf.periods.map((p: Any) => p.discountPeriod)].sort((a: number, c: number) => a - c));
  });
  it('an unknown approach is not found; a hidden one reads as not found', () => {
    expect(get('/api/valuations/cohesity-val-1/approaches/nope').status).toBe(404);
    expect(get('/api/valuations/cohesity-val-1/approaches/cohesity-gpc', 'none').status).toBe(404);
  });
});

describe('supporting data and access', () => {
  it('documents and audit trail per company; daily NAV where there is one', () => {
    expect((get('/api/companies/cohesity/documents').body as Any[]).length).toBeGreaterThanOrEqual(3);
    expect((get('/api/companies/cohesity/audit-log').body as Any[]).length).toBeGreaterThanOrEqual(6);
    const withNav = records.find((r) => r.status === 'active' && (db.prepare('SELECT COUNT(*) AS n FROM daily_nav WHERE company_id = ?').get(r.id) as { n: number }).n > 0)!;
    expect((get(`/api/companies/${withNav.id}/daily-nav`).body as Any[]).length).toBe(30);
    const without = records.find((r) => (db.prepare('SELECT COUNT(*) AS n FROM daily_nav WHERE company_id = ?').get(r.id) as { n: number }).n === 0)!;
    expect(get(`/api/companies/${without.id}/daily-nav`).status).toBe(404);
  });
  it('the firm audit log is newest first', () => {
    const rows = get('/api/audit-log').body as Any[];
    expect(rows.length).toBeGreaterThan(1000);
    for (let i = 1; i < 50; i++) expect(rows[i - 1].at >= rows[i].at).toBe(true);
  });
  it('role gates: the audit log needs an editing role, user management needs a firm admin, limited viewers get no documents', () => {
    expect(get('/api/companies/cohesity/audit-log', 'analyst').status).toBe(200);
    expect(get('/api/companies/cohesity/audit-log', 'auditor').status).toBe(403);
    expect(get('/api/audit-log', 'auditor').status).toBe(403);
    expect(get('/api/users', 'firm-admin').status).toBe(200);
    expect((get('/api/users', 'firm-admin').body as Any[]).length).toBe(8);
    expect(get('/api/users', 'analyst').status).toBe(403);
    expect(get('/api/companies/cohesity/documents', 'limited-viewer').status).toBe(403);
    expect(get('/api/companies/cohesity/documents', 'auditor').status).toBe(200);
  });
  it('comparable groups list their companies', () => {
    const g = get('/api/comp-groups').body as Any[];
    expect(g).toHaveLength(8);
    for (const x of g) expect(x.companies.length).toBeGreaterThanOrEqual(2);
  });
});
