import { describe, expect, it } from 'vitest';
import { blackScholesCall, normalCdf, opmAllocation } from './opm.js';

/**
 * Reference values from an independent implementation (not this engine):
 *   Call(S=100, K=100, r=5%, σ=20%, T=1) = 10.450583572185565   (the textbook value, 10.4506)
 *   Call(S=100, K=80,  r=5%, σ=20%, T=1) = 24.58883544392775
 *   Φ(1.96) = 0.9750021048517795     Φ(−4) = 3.167124183311992e-05
 */
describe('normal CDF', () => {
  it('matches known values, including the tail', () => {
    expect(normalCdf(0)).toBe(0.5);
    expect(normalCdf(1.96)).toBeCloseTo(0.9750021048517795, 12);
    expect(normalCdf(-1.96)).toBeCloseTo(1 - 0.9750021048517795, 12);
    expect(normalCdf(-4)).toBeCloseTo(3.167124183311992e-5, 14);
    expect(normalCdf(8)).toBeCloseTo(1, 14);
  });
});

describe('Black-Scholes call', () => {
  it('is the textbook 10.4506', () => {
    expect(blackScholesCall(100, 100, 0.05, 0.2, 1)).toBeCloseTo(10.450583572185565, 9);
    expect(blackScholesCall(100, 80, 0.05, 0.2, 1)).toBeCloseTo(24.58883544392775, 9);
  });
  it('collapses to intrinsic value at expiry or zero volatility, and to the stock at strike 0', () => {
    expect(blackScholesCall(100, 80, 0.05, 0.2, 0)).toBe(20);
    expect(blackScholesCall(100, 120, 0.05, 0.2, 0)).toBe(0);
    expect(blackScholesCall(100, 0, 0.05, 0.2, 1)).toBe(100);
    expect(blackScholesCall(100, 80, 0.05, 0, 1)).toBeCloseTo(100 - 80 * Math.exp(-0.05), 12);
  });
});

describe('OPM allocation', () => {
  // Tranche [0, 100): Call(0) − Call(100) = 100 − 10.450583572185565 = 89.54941642781444, all to A.
  // Tranche [100, ∞): Call(100) = 10.450583572185565, A and B half each.
  //   A = 89.54941642781444 + 5.225291786092782 = 94.77470821390722     B = 5.225291786092782
  const tranches = [
    { from: 0, to: 100, participation: [{ id: 'A', fraction: 1 }, { id: 'B', fraction: 0 }] },
    { from: 100, to: null, participation: [{ id: 'A', fraction: 0.5 }, { id: 'B', fraction: 0.5 }] },
  ];
  it('splits the equity by tranche and the tranches add up to the equity value', () => {
    const r = opmAllocation({ equity: 100, riskFree: 0.05, volatility: 0.2, maturity: 1, tranches });
    if ('problem' in r) throw new Error(r.problem);
    expect(r.byTranche[0]).toBeCloseTo(89.54941642781444, 9);
    expect(r.byTranche[1]).toBeCloseTo(10.450583572185565, 9);
    const [a, b] = r.bySecurity.map((s) => (s.amount.kind === 'value' ? s.amount.value : NaN));
    expect(a).toBeCloseTo(94.77470821390722, 9);
    expect(b).toBeCloseTo(5.225291786092782, 9);
    expect(a! + b!).toBeCloseTo(100, 9);
  });
  it('reports a problem rather than a number for bad inputs', () => {
    expect(opmAllocation({ equity: -1, riskFree: 0.05, volatility: 0.2, maturity: 1, tranches })).toHaveProperty('problem');
    expect(opmAllocation({ equity: 100, riskFree: 0.05, volatility: 0, maturity: 1, tranches })).toHaveProperty('problem');
    expect(opmAllocation({ equity: 100, riskFree: 0.05, volatility: 0.2, maturity: 0, tranches })).toHaveProperty('problem');
    expect(opmAllocation({ equity: 100, riskFree: 0.05, volatility: 0.2, maturity: 1, tranches: [{ from: 0, to: null, participation: [{ id: 'A', fraction: 0.9 }] }] })).toHaveProperty('problem');
  });
});
