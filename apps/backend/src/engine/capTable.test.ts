import { describe, expect, it } from 'vitest';
import { absent, value } from '../../../core/build/index.js';
import { accruedDividends, capTable, fullyDiluted, fundOwnership, liquidationPreference, pikShares, type SecurityInput } from './capTable.js';

const val = (v: { kind: string; value?: number }) => (v.kind === 'value' ? v.value : v.kind);
const MD = '2026-01-01';

/**
 * Preferred A: 200 shares, OIP 10, converts 2:1, 8% dividend compounding quarterly, paid in kind, from 2025-01-01.
 * One year (365 days). Reference values computed independently of the engine:
 *   accrued = (10 × (1 + 0.08 ÷ 4)^4 − 10) × 200 = 164.86432
 *   PIK shares = 164.86432 ÷ 10 = 16.486432      FD = (200 + 16.486432) × 2 = 432.972864
 *   liquidation preference = 200 × 10 × 1 + 164.86432 = 2164.86432
 */
const pref: SecurityInput = {
  id: 'a', name: 'Series A', type: 'preferred', shares: 200, conversionRate: 2, originalIssuePrice: 10, liquidationMultiple: 1,
  dividend: { rate: 0.08, periodsPerYear: 4, pik: true, investmentDate: '2025-01-01' },
};

describe('accrued dividends, PIK and liquidation preference', () => {
  it('compounds quarterly over one year', () => {
    expect(val(accruedDividends(pref, MD))).toBeCloseTo(164.86432, 9);
    expect(val(pikShares(pref, accruedDividends(pref, MD)))).toBeCloseTo(16.486432, 9);
    expect(val(fullyDiluted(pref, MD))).toBeCloseTo(432.972864, 9);
    expect(val(liquidationPreference(pref, MD))).toBeCloseTo(2164.86432, 9);
  });
  it('simple interest over one year is rate × OIP × shares: 0.08 × 10 × 200 = 160', () => {
    expect(val(accruedDividends({ ...pref, dividend: { rate: 0.08, pik: false, investmentDate: '2025-01-01' } }, MD))).toBeCloseTo(160, 9);
  });
  it('a security dated after the measurement date has accrued nothing, a real zero, not a negative', () => {
    const s = { ...pref, dividend: { ...pref.dividend!, investmentDate: '2027-01-01' } };
    expect(val(accruedDividends(s, MD))).toBe(0);
    expect(val(fullyDiluted(s, MD))).toBe(400); // 200 × 2, no PIK
  });
  it('no dividend terms is a zero accrual; cash dividends add no PIK shares', () => {
    expect(val(accruedDividends({ ...pref, dividend: undefined }, MD))).toBe(0);
    expect(val(pikShares({ ...pref, dividend: { rate: 0.08, pik: false, investmentDate: '2025-01-01' } }, value(160)))).toBe(0);
  });
  it('PIK with no original issue price is not applicable, not Infinity', () => {
    expect(pikShares({ ...pref, originalIssuePrice: 0 }, value(160))).toMatchObject({ absence: 'not-applicable' });
  });
  it('a missing price is not calculated; only preferred has a liquidation preference', () => {
    expect(accruedDividends({ ...pref, originalIssuePrice: null }, MD)).toMatchObject({ absence: 'not-calculated' });
    expect(liquidationPreference({ id: 'c', name: 'Common', type: 'common', shares: 5 }, MD)).toMatchObject({ absence: 'not-applicable' });
  });
});

describe('ownership', () => {
  // Common 600; Preferred 200 × 2 = 400; Option 100 (gross); Unissued 100.
  // Σ FD = 1200; Σ excluding unissued = 1100.
  //   current: 600/1100, 400/1100, 100/1100, n/a      FD: 600/1200 = 0.5, 400/1200, 100/1200, 100/1200
  const secs: SecurityInput[] = [
    { id: 'c', name: 'Common', type: 'common', shares: 600 },
    { id: 'p', name: 'Preferred', type: 'preferred', shares: 200, conversionRate: 2, originalIssuePrice: 10 },
    { id: 'o', name: 'Options', type: 'option', shares: 100, strike: 5 },
    { id: 'u', name: 'Unissued', type: 'unissued-options', shares: 100 },
  ];
  it('uses the two denominators', () => {
    const t = capTable(secs, MD);
    expect(val(t.totalFullyDiluted)).toBe(1200);
    expect(val(t.totalOutstanding)).toBe(1100);
    expect(t.rows.map((r) => val(r.currentOwnership))).toEqual([600 / 1100, 400 / 1100, 100 / 1100, 'absent']);
    expect(t.rows[3]!.currentOwnership).toMatchObject({ absence: 'not-applicable' });
    expect(t.rows.map((r) => val(r.fdOwnership))).toEqual([0.5, 400 / 1200, 100 / 1200, 100 / 1200]);
  });
  it('options count gross: the strike does not reduce diluted shares', () => {
    expect(val(capTable(secs, MD).rows[2]!.fullyDiluted)).toBe(100);
  });
  it('notes are left out of the current-ownership denominator but not the FD one', () => {
    const t = capTable([...secs, { id: 'n', name: 'Note', type: 'note', shares: 50 }], MD);
    expect(val(t.totalOutstanding)).toBe(1100);
    expect(val(t.totalFullyDiluted)).toBe(1250);
  });
  it('a security with no shares leaves the totals not calculated, never a partial sum', () => {
    const t = capTable([...secs, { id: 'x', name: 'New', type: 'common', shares: null }], MD);
    expect(t.totalFullyDiluted).toMatchObject({ absence: 'not-calculated' });
    expect(t.rows[0]!.fdOwnership).toMatchObject({ absence: 'not-calculated' });
    expect(t.rows[4]!.fullyDiluted).toMatchObject({ absence: 'not-entered' });
  });
  it('no diluted shares is not applicable, not NaN', () => {
    const t = capTable([{ id: 'c', name: 'Common', type: 'common', shares: 0 }], MD);
    expect(t.rows[0]!.fdOwnership).toMatchObject({ absence: 'not-applicable' });
  });
  it('fund ownership is its as-converted shares over total FD: 100 ÷ 1200', () => {
    expect(val(fundOwnership(value(100), value(1200)))).toBeCloseTo(100 / 1200, 12);
    expect(fundOwnership(absent('not-entered'), value(1200))).toMatchObject({ absence: 'not-entered' });
    expect(fundOwnership(value(1), value(0))).toMatchObject({ absence: 'not-applicable' });
  });
});
