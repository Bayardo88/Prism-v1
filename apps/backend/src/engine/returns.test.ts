import { describe, expect, it } from 'vitest';
import { absent, value } from '../../../core/build/index.js';
import { moic, xirr } from './returns.js';

const val = (v: { kind: string; value?: number }) => (v.kind === 'value' ? v.value : v.kind);

describe('MOIC', () => {
  it('is total value over invested: 300 ÷ 100 = 3', () => expect(val(moic(value(300), value(100)))).toBe(3));
  it('a real zero value is 0.00x, a zero cost is not applicable', () => {
    expect(val(moic(value(0), value(100)))).toBe(0);
    expect(moic(value(300), value(0))).toMatchObject({ absence: 'not-applicable' });
  });
  it('a missing side stays absent', () => expect(moic(absent('draft'), value(100))).toMatchObject({ absence: 'draft' }));
});

describe('XIRR', () => {
  it('−1000 then +1100 one year (365 days) later is 10%', () => {
    expect(val(xirr([{ date: '2025-01-01', amount: -1000 }, { date: '2026-01-01', amount: 1100 }]))).toBeCloseTo(0.1, 9);
  });
  // 500 ÷ 1.1 + 660 ÷ 1.21 = 454.5454… + 545.4545… = 1000, so the rate is exactly 10%
  it('solves several flows: −1000, +500 at 1 year, +660 at 2 years is 10%', () => {
    const flows = [{ date: '2027-01-01', amount: 660 }, { date: '2025-01-01', amount: -1000 }, { date: '2026-01-01', amount: 500 }];
    expect(val(xirr(flows))).toBeCloseTo(0.1, 9);
  });
  it('a loss is a negative rate: −1000 then +900 a year later is −10%', () => {
    expect(val(xirr([{ date: '2025-01-01', amount: -1000 }, { date: '2026-01-01', amount: 900 }]))).toBeCloseTo(-0.1, 9);
  });
  it('needs an outflow and an inflow', () => {
    expect(xirr([{ date: '2025-01-01', amount: -1000 }])).toMatchObject({ absence: 'not-applicable' });
    expect(xirr([{ date: '2025-01-01', amount: -1000 }, { date: '2026-01-01', amount: -5 }])).toMatchObject({ absence: 'not-applicable' });
    expect(xirr([{ date: '2025-01-01', amount: 10 }, { date: '2026-01-01', amount: 20 }])).toMatchObject({ absence: 'not-applicable' });
  });
});
