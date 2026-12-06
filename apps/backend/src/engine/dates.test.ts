import { describe, expect, it } from 'vitest';
import { daysBetween, isBefore, nextFiscalYearEnd, yearFrac } from './dates.js';

describe('dates', () => {
  it('counts days, signed', () => {
    expect(daysBetween('2025-01-01', '2025-04-11')).toBe(100); // 31 + 28 + 31 + 10
    expect(daysBetween('2025-04-11', '2025-01-01')).toBe(-100);
    expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2); // a leap year
  });
  it('year fraction is actual/365 and signed, so a reversed pair is negative, not swapped', () => {
    expect(yearFrac('2025-01-01', '2026-01-01')).toBe(1);
    expect(yearFrac('2026-01-01', '2025-01-01')).toBe(-1);
  });
  it('orders dates', () => {
    expect(isBefore('2025-01-01', '2025-01-02')).toBe(true);
    expect(isBefore('2025-01-02', '2025-01-02')).toBe(false);
  });
  it('finds the next fiscal year end on or after a date, for any year end (not only 31 December)', () => {
    expect(nextFiscalYearEnd('2026-03-31', 6, 30)).toBe('2026-06-30');
    expect(nextFiscalYearEnd('2026-06-30', 6, 30)).toBe('2026-06-30');
    expect(nextFiscalYearEnd('2026-07-01', 6, 30)).toBe('2027-06-30');
    expect(nextFiscalYearEnd('2026-03-31', 12, 31)).toBe('2026-12-31');
  });
  it('rejects a non-date rather than computing with NaN', () => {
    expect(() => daysBetween('nope', '2025-01-01')).toThrow();
  });
});
