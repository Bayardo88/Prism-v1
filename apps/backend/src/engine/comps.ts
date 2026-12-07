/**
 * Comparable-company and transaction statistics, and the weighted enterprise value.
 *
 *   Multiple = EV ÷ metric     Applied EV = metric × selected multiple
 *   Weighted EV = Σ weight × EV   (weights total 1)
 *
 * Percentiles use inclusive linear interpolation: rank = p ÷ 100 × (n − 1), the same as the
 * spreadsheet PERCENTILE.INC. A company is left out when it is disabled or its multiple does not exist
 * (metric missing, zero or negative). With nothing left, a statistic is `not-calculated`, never 0.
 */
import { absent, isValue, value, type Value } from '../../../core/build/index.js';
import { WEIGHT_TOLERANCE } from './summary.js';

export function percentile(values: readonly number[], p: number): number | undefined {
  if (values.length === 0 || !(p >= 0 && p <= 100)) return undefined;
  const xs = [...values].sort((a, b) => a - b);
  const rank = (p / 100) * (xs.length - 1);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  return xs[lo]! + (xs[hi]! - xs[lo]!) * (rank - lo);
}
export const median = (values: readonly number[]): number | undefined => percentile(values, 50);
export const mean = (values: readonly number[]): number | undefined =>
  values.length === 0 ? undefined : values.reduce((t, x) => t + x, 0) / values.length;

export interface CompInput { id: string; ev: number | null; metric: number | null; enabled: boolean }

/** EV ÷ metric. A missing EV is not entered; a missing, zero or negative metric has no multiple. */
export function multiple(ev: number | null, metric: number | null): Value {
  if (ev === null) return absent('not-entered', 'no enterprise value');
  if (metric === null) return absent('not-entered', 'no metric');
  if (metric <= 0) return absent('not-applicable', 'the metric is zero or negative');
  return value(ev / metric);
}

export interface CompStatistics { count: number; median: Value; mean: Value; p25: Value; p75: Value }

export function statistics(comps: readonly CompInput[]): CompStatistics {
  const xs = comps.filter((c) => c.enabled).map((c) => multiple(c.ev, c.metric)).filter(isValue).map((v) => v.value);
  const of = (n: number | undefined): Value => (n === undefined ? absent('not-calculated', 'no company contributes a multiple') : value(n));
  return { count: xs.length, median: of(median(xs)), mean: of(mean(xs)), p25: of(percentile(xs, 25)), p75: of(percentile(xs, 75)) };
}

export type Selection = 'median' | 'mean' | 'p25' | 'p75' | { specified: number | null };

export function selectedMultiple(stats: CompStatistics, selection: Selection): Value {
  if (typeof selection === 'object') return selection.specified === null ? absent('not-entered', 'no specified multiple') : value(selection.specified);
  return stats[selection];
}

/** metric × multiple. */
export function appliedEv(metric: number | null, mult: Value): Value {
  if (metric === null) return absent('not-entered', 'no metric');
  if (!isValue(mult)) return mult;
  return value(metric * mult.value);
}

/**
 * Σ weight × EV. Weights are fractions that total 1 (tolerance 1e-6). A total of 0 is `not-calculated`
 * ("nothing is selected"), never an enterprise value of 0. Off-total is not-calculated, nothing rescaled.
 */
export function weightedEv(parts: ReadonlyArray<{ weight: number; ev: Value }>): Value {
  const total = parts.reduce((t, p) => t + p.weight, 0);
  if (total === 0) return absent('not-calculated', 'no weight is assigned');
  if (Math.abs(total - 1) > WEIGHT_TOLERANCE) return absent('not-calculated', 'weights do not total 100%');
  let acc = 0;
  for (const p of parts) {
    if (p.weight === 0) continue;
    if (!isValue(p.ev)) return absent('not-calculated', 'a weighted method has no value');
    acc += p.weight * p.ev.value;
  }
  return value(acc);
}
