import { describe, expect, it } from 'vitest';
import { dcf, nolSchedule, wacc, type DcfInput } from './dcf.js';

const val = (v: { kind: string; value?: number }) => (v.kind === 'value' ? v.value : v.kind);

describe('WACC', () => {
  // Ke 12%, Kd 6%, debt weight 30%, tax 25%: 0.12 × 0.7 + 0.06 × 0.75 × 0.3 = 0.084 + 0.0135 = 0.0975
  it('weights the cost of equity and the after-tax cost of debt', () => {
    expect(val(wacc({ costOfEquity: 0.12, costOfDebt: 0.06, debtWeight: 0.3, taxRate: 0.25 }))).toBeCloseTo(0.0975, 12);
  });
  it('all equity is the cost of equity', () => {
    expect(val(wacc({ costOfEquity: 0.12, costOfDebt: 0.06, debtWeight: 0, taxRate: 0.25 }))).toBeCloseTo(0.12, 12);
  });
  it('a missing input is not calculated; a weight outside 0..1 is not applicable', () => {
    expect(wacc({ costOfEquity: null, costOfDebt: 0.06, debtWeight: 0.3, taxRate: 0.25 })).toMatchObject({ absence: 'not-calculated' });
    expect(wacc({ costOfEquity: 0.12, costOfDebt: 0.06, debtWeight: 1.2, taxRate: 0.25 })).toMatchObject({ absence: 'not-applicable' });
  });
});

describe('NOL schedule', () => {
  // pre 150, post 100, tax 25%.
  //  p1 EBIT 100: 100% of pre → min(100, 150) = 100; nothing left. pre 50. saving 25
  //  p2 EBIT 200: pre min(200, 50) = 50; remaining 150; 80% cap = 120, post 100 → 100. saving 150 × 0.25 = 37.5
  //  p3 EBIT 50: no balance left. saving 0
  it('uses pre-2018 balances in full, then later balances up to 80% of what remains', () => {
    const s = nolSchedule([100, 200, 50], { pre: 150, post: 100 }, 0.25);
    expect(s.map((x) => [x.applied100, x.applied80])).toEqual([[100, 0], [50, 100], [0, 0]]);
    expect(s.map((x) => x.saving)).toEqual([25, 37.5, 0]);
    expect(s[2]).toMatchObject({ pre: 0, post: 0 });
  });
  // post 0; p1 EBIT −40 adds 40; p2 EBIT 100: 80% cap 80, balance 40 → 40; saving 10
  it('a loss adds to the later balance, used against later profit', () => {
    const s = nolSchedule([-40, 100], { pre: 0, post: 0 }, 0.25);
    expect(s[0]).toMatchObject({ post: 40, saving: 0 });
    expect(s[1]).toMatchObject({ applied80: 40, saving: 10, post: 0 });
  });
  it('the 80% cap limits a large balance', () => {
    expect(nolSchedule([100], { pre: 0, post: 1000 }, 0.25)[0]!.applied80).toBe(80);
  });
});

/**
 * Plain case: tax 0, no D&A, capex, intangibles or working-capital change, so FCF = EBITDA = 100, 110, 121.
 * MD 2025-12-31, first period end 2026-12-31 (stub = 365/365 = 1), WACC 10%. Periods are 0.5, 1.5, 2.5.
 * Reference values computed independently of the engine:
 *   Σ PV = 286.0387767736777
 *   perpetuity (g 3%):  TV = 121 × 1.03 ÷ 0.07 = 1780.428571…, PV = TV × 1.1^−2.5 = 1402.952095…, EV = 1688.990872…
 *   8× EBITDA at end of year 3: 968 ÷ 1.1^3 = 727.272727…, EV = 1013.311504…
 *   H-model (gL 3%, gS 8%, 6 years → H 3): TV = (124.63 + 121 × 3 × 0.05) ÷ 0.07 = 2039.714285…, EV = 1893.304284…
 */
const base: DcfInput = {
  measurementDate: '2025-12-31', taxRate: 0, wacc: 0.1, openingNwc: 0,
  periods: [
    { end: '2026-12-31', revenue: 500, ebitda: 100, depreciation: 0, amortization: 0, capex: 0, intangibles: 0, nwc: 0 },
    { end: '2027-12-31', revenue: 550, ebitda: 110, depreciation: 0, amortization: 0, capex: 0, intangibles: 0, nwc: 0 },
    { end: '2028-12-31', revenue: 605, ebitda: 121, depreciation: 0, amortization: 0, capex: 0, intangibles: 0, nwc: 0 },
  ],
  terminal: { method: 'perpetuity', growth: 0.03 },
};

describe('DCF', () => {
  it('perpetuity growth, mid-year', () => {
    const r = dcf(base);
    expect(r.stub).toBe(1);
    expect(r.periods.map((p) => p.discountPeriod)).toEqual([0.5, 1.5, 2.5]);
    expect(val(r.sumPresentValue)).toBeCloseTo(286.0387767736777, 9);
    expect(val(r.terminalValue)).toBeCloseTo(1780.4285714285713, 9);
    expect(val(r.terminalPresentValue)).toBeCloseTo(1402.9520956042284, 9);
    expect(val(r.enterpriseValue)).toBeCloseTo(1688.990872377906, 9);
  });
  it('exit multiple is discounted from the end of the final year', () => {
    const r = dcf({ ...base, terminal: { method: 'multiple', metric: 'ebitda', multiple: 8 } });
    expect(val(r.terminalValue)).toBe(968);
    expect(val(r.enterpriseValue)).toBeCloseTo(1013.3115040464047, 9);
  });
  it('H-model', () => {
    const r = dcf({ ...base, terminal: { method: 'h-model', longTermGrowth: 0.03, highGrowth: 0.08, years: 6 } });
    expect(val(r.terminalValue)).toBeCloseTo(2039.7142857142856, 9);
    expect(val(r.enterpriseValue)).toBeCloseTo(1893.3042843591043, 9);
  });
  it('growth at or above WACC is not applicable, with a reason, and no EV', () => {
    const r = dcf({ ...base, terminal: { method: 'perpetuity', growth: 0.1 } });
    expect(r.terminalValue).toMatchObject({ absence: 'not-applicable' });
    expect(r.enterpriseValue).toMatchObject({ absence: 'not-calculated' });
    expect(r.issues).toEqual(['Terminal growth must be below WACC.']);
  });
  it('negative terminal growth is valid (a shrinking business)', () => {
    const r = dcf({ ...base, terminal: { method: 'perpetuity', growth: -0.02 } });
    expect(val(r.terminalValue)).toBeCloseTo((121 * 0.98) / 0.12, 9);
  });
  it('a stub period prorates the first cash flow and shifts the discount periods', () => {
    // MD 2025-12-31 to 2026-06-30 is 181 days: stub = 181/365
    const stub = 181 / 365;
    const r = dcf({ ...base, periods: base.periods.map((p, i) => ({ ...p, end: ['2026-06-30', '2027-06-30', '2028-06-30'][i]! })) });
    expect(r.stub).toBeCloseTo(stub, 12);
    expect(r.periods[0]!.discountPeriod).toBeCloseTo(stub / 2, 12);
    expect(r.periods[1]!.discountPeriod).toBeCloseTo(stub + 0.5, 12);
    expect(r.periods[2]!.discountPeriod).toBeCloseTo(stub + 1.5, 12);
    expect(val(r.periods[0]!.cashFlow)).toBeCloseTo(stub * 100, 9);
    expect(val(r.periods[1]!.cashFlow)).toBe(110);
  });
  it('works for a fiscal year that does not end in December (the stub follows the real period end)', () => {
    const r = dcf({ ...base, measurementDate: '2026-03-31', periods: base.periods.map((p, i) => ({ ...p, end: ['2026-06-30', '2027-06-30', '2028-06-30'][i]! })) });
    expect(r.stub).toBeCloseTo(91 / 365, 12);
  });
  it('taxes only positive EBIT and counts D&A, capex, intangibles and working capital', () => {
    // EBITDA 200, D&A 50 + 30 → EBIT 120; tax 25% → 30; FCF = 120 − 30 + 80 − 40 − 10 + (20 − 25) = 115
    const r = dcf({
      ...base, taxRate: 0.25, openingNwc: 20,
      periods: [{ end: '2026-12-31', revenue: 1000, ebitda: 200, depreciation: 50, amortization: 30, capex: 40, intangibles: 10, nwc: 25 }],
      terminal: { method: 'multiple', metric: 'ebitda', multiple: 5 },
    });
    expect(val(r.periods[0]!.ebit)).toBe(120);
    expect(val(r.periods[0]!.fcf)).toBe(115);
  });
  it('no tax shield on a loss', () => {
    const r = dcf({ ...base, taxRate: 0.25, periods: [{ ...base.periods[0]!, ebitda: -50 }], terminal: { method: 'multiple', metric: 'ebitda', multiple: 5 } });
    expect(val(r.periods[0]!.fcf)).toBe(-50);
  });
  it('adds the present value of NOL savings, discounted with the period factor', () => {
    // tax 25%, EBITDA 100/110/121, pre balance 150: p1 uses 100 (saving 25), p2 uses 50 (saving 12.5)
    // The cash taxes themselves are in the FCF: 100 × 0.25 etc. The NOL saving is added separately.
    const withTax = { ...base, taxRate: 0.25 };
    const a = dcf(withTax);
    const b = dcf({ ...withTax, nol: { pre: 150, post: 0 } });
    const df = (period: number) => 1.1 ** -period;
    expect(val(b.nolPresentValue)).toBeCloseTo(25 * df(0.5) + 12.5 * df(1.5), 9);
    expect(val(b.enterpriseValue)).toBeCloseTo((val(a.enterpriseValue) as number) + 25 * df(0.5) + 12.5 * df(1.5), 9);
  });
  it('a missing input leaves the valuation not calculated, never a partial sum', () => {
    const r = dcf({ ...base, periods: [base.periods[0]!, { ...base.periods[1]!, capex: null }, base.periods[2]!] });
    expect(r.enterpriseValue).toMatchObject({ absence: 'not-calculated' });
    expect(r.periods[1]!.fcf).toMatchObject({ absence: 'not-calculated' });
    expect(r.issues[0]).toContain('capex is missing');
  });
  it('rejects no periods and a first period before the measurement date', () => {
    expect(dcf({ ...base, periods: [] }).enterpriseValue).toMatchObject({ absence: 'not-calculated' });
    expect(dcf({ ...base, measurementDate: '2027-01-01' }).enterpriseValue).toMatchObject({ absence: 'not-calculated' });
  });
});
