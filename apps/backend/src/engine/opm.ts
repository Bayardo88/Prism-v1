/**
 * The option pricing model: Black-Scholes and the breakpoint allocation of equity value.
 *
 *   d1 = (ln(S ÷ K) + (r + σ² ÷ 2) T) ÷ (σ √T)      d2 = d1 − σ √T
 *   Call = S Φ(d1) − K e^(−rT) Φ(d2)
 *
 * Allocation: each tranche between breakpoints [a, b) is worth Call(a) − Call(b) (Call(∞) = 0), and is shared
 * by the securities that participate in it. Call(0) = S, so the tranches add up to the equity value exactly.
 * Textbook formulas; finance sign-off pending (P6).
 */
import { absent, value, type Value } from '../../../core/build/index.js';

/** erf by series for small |x| and a continued fraction for the tail; about 1e-13 accurate. */
function erf(x: number): number {
  const ax = Math.abs(x);
  if (ax < 3) {
    let term = ax;
    let sum = ax;
    for (let n = 1; n < 100; n++) {
      term *= (-ax * ax) / n;
      const add = term / (2 * n + 1);
      sum += add;
      if (Math.abs(add) < 1e-17) break;
    }
    return Math.sign(x) * (2 / Math.sqrt(Math.PI)) * sum;
  }
  // erfc(x) = exp(−x²) / (x √π) × 1 / (1 + (1/(2x²)) / (1 + (2/(2x²)) / (1 + …)))
  let f = 0;
  for (let k = 60; k >= 1; k--) f = (k / 2) / (ax + f);
  const erfc = Math.exp(-ax * ax) / Math.sqrt(Math.PI) / (ax + f);
  return Math.sign(x) * (1 - erfc);
}

export const normalCdf = (x: number): number => 0.5 * (1 + erf(x / Math.SQRT2));

/** Black-Scholes call. K = 0 is the stock itself; T = 0 or σ = 0 collapse to intrinsic value. */
export function blackScholesCall(S: number, K: number, r: number, sigma: number, T: number): number {
  if (K <= 0) return S;
  if (T <= 0) return Math.max(S - K, 0);
  if (sigma <= 0) return Math.max(S - K * Math.exp(-r * T), 0);
  const sd = sigma * Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + (sigma * sigma) / 2) * T) / sd;
  const d2 = d1 - sd;
  return S * normalCdf(d1) - K * Math.exp(-r * T) * normalCdf(d2);
}

export interface Tranche {
  /** Lower breakpoint of the tranche, in equity value. */
  from: number;
  /** Upper breakpoint, or null for the open-ended last tranche. */
  to: number | null;
  /** Share of the tranche each security takes; the fractions total 1. */
  participation: ReadonlyArray<{ id: string; fraction: number }>;
}

export interface OpmInput { equity: number; riskFree: number; volatility: number; maturity: number; tranches: readonly Tranche[] }
export interface OpmResult { byTranche: number[]; bySecurity: Array<{ id: string; amount: Value }> }

export function opmAllocation(i: OpmInput): OpmResult | { problem: string } {
  if (i.equity < 0) return { problem: 'equity value is negative' };
  if (!(i.volatility > 0) || !(i.maturity > 0)) return { problem: 'volatility and maturity must be above 0' };
  for (const t of i.tranches) {
    const total = t.participation.reduce((s, p) => s + p.fraction, 0);
    if (Math.abs(total - 1) > 1e-6) return { problem: 'participation does not total 100% in a tranche' };
  }
  const call = (k: number | null) => (k === null ? 0 : blackScholesCall(i.equity, k, i.riskFree, i.volatility, i.maturity));
  const byTranche = i.tranches.map((t) => call(t.from) - call(t.to));
  const ids = [...new Set(i.tranches.flatMap((t) => t.participation.map((p) => p.id)))];
  const bySecurity = ids.map((id) => ({
    id,
    amount: value(i.tranches.reduce((s, t, k) => s + byTranche[k]! * (t.participation.find((p) => p.id === id)?.fraction ?? 0), 0)),
  }));
  return { byTranche, bySecurity };
}

export const noAllocation = (reason: string): Value => absent('not-calculated', reason);
