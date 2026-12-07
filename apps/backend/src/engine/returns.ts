/**
 * Returns: MOIC and XIRR.
 *
 *   MOIC = total value ÷ invested capital        not applicable when nothing was invested (never 0.00x)
 *   XIRR : the rate r with Σ amount_i ÷ (1 + r)^(days_i ÷ 365) = 0, days counted from the first flow
 */
import { absent, ratio, value, type Value } from '../../../core/build/index.js';
import { daysBetween } from './dates.js';

export const moic = (totalValue: Value, invested: Value): Value => ratio(totalValue, invested);

export interface CashFlow { date: string; amount: number }

/** Needs at least one outflow and one inflow. Solved by bisection (robust) after bracketing. */
export function xirr(flows: readonly CashFlow[]): Value {
  if (flows.length < 2) return absent('not-applicable', 'needs at least two cash flows');
  if (!flows.some((f) => f.amount < 0) || !flows.some((f) => f.amount > 0)) return absent('not-applicable', 'needs an outflow and an inflow');
  const sorted = [...flows].sort((a, b) => daysBetween(b.date, a.date));
  const t0 = sorted[0]!.date;
  const npv = (r: number) => sorted.reduce((s, f) => s + f.amount / (1 + r) ** (daysBetween(t0, f.date) / 365), 0);
  let lo = -0.999999;
  let hi = 1;
  while (npv(hi) > 0 && hi < 1e6) hi *= 2;
  if (!(npv(lo) * npv(hi) <= 0)) return absent('not-applicable', 'the cash flows have no rate of return');
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (npv(lo) * npv(mid) <= 0) hi = mid; else lo = mid;
  }
  return value((lo + hi) / 2);
}
