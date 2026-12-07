import { describe, expect, it } from 'vitest';
import { approachEv, type ApproachSpec, type SubjectMetrics } from './approachValue.js';
import type { DcfInput } from './dcf.js';

const val = (v: { kind: string; value?: number }) => (v.kind === 'value' ? v.value : v.kind);
const subject: SubjectMetrics = { ltmRevenue: 8_800_000, ntmRevenue: 16_000_000, ltmEbitda: -1_180_000, ntmEbitda: 2_000_000 };
const spec = (o: Partial<ApproachSpec>): ApproachSpec => ({ type: 'gpc', metric: 'ntm-revenue', selection: 'specified', specifiedMultiple: 10.5, enteredEv: null, comps: [], ...o });

describe('approach enterprise value', () => {
  // Cohesity's fixture, worked by hand: 16,000,000 × 10.5 = 168,000,000; 16,000,000 × 10.046875 = 160,750,000
  it('applies a specified multiple to the subject metric', () => {
    expect(val(approachEv(spec({}), subject))).toBe(168_000_000);
    expect(val(approachEv(spec({ type: 'ma-comps', specifiedMultiple: 10.046875 }), subject))).toBe(160_750_000);
  });
  // Enabled revenue multiples 10, 8, 12 (the third comparable is disabled): median 9 → 16,000,000 × 9 = 144,000,000
  it('applies a statistic of the enabled comparables', () => {
    const comps = [
      { ev: 100, revenue: 10, ebitda: 5, enabled: true },
      { ev: 80, revenue: 10, ebitda: 4, enabled: true },
      { ev: 999, revenue: 10, ebitda: 9, enabled: false },
    ];
    expect(val(approachEv(spec({ selection: 'median', comps }), subject))).toBe(16_000_000 * 9);
    expect(val(approachEv(spec({ selection: 'p25', comps }), subject))).toBe(16_000_000 * 8.5);
  });
  it('uses the comparable EBITDA when the metric is EBITDA: EV ÷ EBITDA 20 and 20 → 20 × 2,000,000', () => {
    const comps = [{ ev: 100, revenue: 1, ebitda: 5, enabled: true }, { ev: 80, revenue: 1, ebitda: 4, enabled: true }];
    expect(val(approachEv(spec({ metric: 'ntm-ebitda', selection: 'median', comps }), subject))).toBe(20 * 2_000_000);
  });
  it('a negative subject metric has no multiple applied to it that makes sense: it still multiplies (the sign is the user\'s to read)', () => {
    expect(val(approachEv(spec({ metric: 'ltm-ebitda' }), subject))).toBe(-1_180_000 * 10.5);
  });
  it('with no comparable contributing, or no metric or selection, the value is absent, never 0', () => {
    expect(approachEv(spec({ selection: 'median', comps: [] }), subject)).toMatchObject({ absence: 'not-calculated' });
    expect(approachEv(spec({ metric: null }), subject)).toMatchObject({ absence: 'not-entered' });
    expect(approachEv(spec({ selection: null }), subject)).toMatchObject({ absence: 'not-entered' });
    expect(approachEv(spec({ selection: 'specified', specifiedMultiple: null }), subject)).toMatchObject({ absence: 'not-entered' });
    expect(approachEv(spec({}), { ...subject, ntmRevenue: null })).toMatchObject({ absence: 'not-entered' });
  });
  it('an entered value is used as entered; none entered is not entered', () => {
    expect(val(approachEv(spec({ type: 'external', enteredEv: 123 }), subject))).toBe(123);
    expect(approachEv(spec({ type: 'external', enteredEv: null }), subject)).toMatchObject({ absence: 'not-entered' });
  });
  it('a DCF approach is the DCF enterprise value (the plain case from the DCF tests, 1688.99)', () => {
    const input: DcfInput = {
      measurementDate: '2025-12-31', taxRate: 0, wacc: 0.1, openingNwc: 0,
      periods: [100, 110, 121].map((e, i) => ({ end: `${2026 + i}-12-31`, revenue: 1, ebitda: e, depreciation: 0, amortization: 0, capex: 0, intangibles: 0, nwc: 0 })),
      terminal: { method: 'perpetuity', growth: 0.03 },
    };
    expect(val(approachEv(spec({ type: 'dcf', dcf: input }), subject))).toBeCloseTo(1688.990872377906, 9);
    expect(approachEv(spec({ type: 'dcf' }), subject)).toMatchObject({ absence: 'not-calculated' });
  });
  it('an unknown approach type is not applicable', () => {
    expect(approachEv(spec({ type: 'mystery' }), subject)).toMatchObject({ absence: 'not-applicable' });
  });
});
