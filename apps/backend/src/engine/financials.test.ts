import { describe, expect, it } from 'vitest';
import { absent, value } from '../../../core/build/index.js';
import { growth, incomeStatement, interpolateTrailing, type PeriodInput } from './financials.js';

const val = (v: { kind: string; value?: number }) => (v.kind === 'value' ? v.value : v.kind);

/**
 * Worked on paper:
 *   Gross profit = 1000 − 400 = 600        EBITDA = 600 − 300 = 300
 *   EBIT = 300 − (50 + 30) = 220           Pretax = 220 − (20 + 10) = 190
 *   Net income = 190 − 40 = 150
 *   Margins: 600/1000 = 0.6, 300/1000 = 0.3, 150/1000 = 0.15
 */
const p: PeriodInput = { revenue: 1000, costOfSales: 400, operatingExpenses: 300, depreciation: 50, amortization: 30, interest: 20, otherExpense: 10, taxes: 40 };

describe('income statement', () => {
  it('works the statement by hand', () => {
    const r = incomeStatement(p);
    expect([r.grossProfit, r.ebitda, r.ebit, r.pretaxIncome, r.netIncome].map(val)).toEqual([600, 300, 220, 190, 150]);
    expect([r.grossMargin, r.ebitdaMargin, r.netMargin].map(val)).toEqual([0.6, 0.3, 0.15]);
  });
  it('a missing input makes what depends on it not calculated, never a partial total', () => {
    const r = incomeStatement({ ...p, costOfSales: null });
    expect(r.grossProfit).toMatchObject({ absence: 'not-calculated' });
    expect(r.ebitda).toMatchObject({ absence: 'not-calculated' });
    expect(r.netIncome).toMatchObject({ absence: 'not-calculated' });
    expect(val(r.revenue)).toBe(1000);
  });
  it('a real zero cost is a zero, not a gap', () => {
    expect(val(incomeStatement({ ...p, costOfSales: 0 }).grossProfit)).toBe(1000);
  });
  it('a margin over zero revenue is not applicable, not 0%', () => {
    const r = incomeStatement({ ...p, revenue: 0 });
    expect(r.grossMargin).toMatchObject({ absence: 'not-applicable' });
    expect(r.ebitdaMargin).toMatchObject({ absence: 'not-applicable' });
  });
  it('a missing revenue leaves margins absent', () => {
    expect(incomeStatement({ ...p, revenue: null }).grossMargin).toMatchObject({ kind: 'absent' });
  });
});

describe('growth', () => {
  it('is current over previous, less one', () => {
    expect(val(growth(value(100), value(120)))).toBeCloseTo(0.2, 12);
    expect(val(growth(value(100), value(0)))).toBe(-1); // a real collapse to zero is -100%
  });
  it('a zero base is not applicable', () => {
    expect(growth(value(0), value(50))).toMatchObject({ absence: 'not-applicable' });
  });
  it('a missing side stays absent', () => {
    expect(growth(absent('not-entered'), value(50))).toMatchObject({ absence: 'not-entered' });
  });
});

describe('trailing-twelve-month interpolation', () => {
  // 100 days between the two year-ends; 50 days in is the midpoint: 100 + (120 − 100) × 50/100 = 110
  const a = { date: '2025-01-01', amount: 100 };
  const b = { date: '2025-04-11', amount: 120 };
  it('interpolates linearly by days', () => {
    expect(val(interpolateTrailing(a, b, '2025-02-20'))).toBe(110);
    expect(val(interpolateTrailing(a, b, '2025-01-01'))).toBe(100);
    expect(val(interpolateTrailing(a, b, '2025-04-11'))).toBe(120);
  });
  it('LTM 132 against that comparable grows by 20% (132 ÷ 110 − 1)', () => {
    expect(val(growth(interpolateTrailing(a, b, '2025-02-20'), value(132)))).toBeCloseTo(0.2, 12);
  });
  it('refuses a date outside the two year-ends or year-ends out of order', () => {
    expect(interpolateTrailing(a, b, '2025-05-01')).toMatchObject({ absence: 'not-applicable' });
    expect(interpolateTrailing(b, a, '2025-02-20')).toMatchObject({ absence: 'not-applicable' });
  });
});
