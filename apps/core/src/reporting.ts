/**
 * What a summary may show: draft is not published (domain-logic.md §8, P8) and
 * empty is not zero (§6, P5), in one place.
 *
 * A fund, firm or Intelligence summary asks `summaryValue(valuation, value)` and
 * passes the answer to `displayValue()`; it never decides for itself whether a
 * number is reportable.
 */
import type { Absence } from './display.js';
import { isReported, type Measurement, type ValuationVersion } from './model.js';

export interface SummaryValue {
  value?: number;
  /** Set when the value must not be shown as a number. Pass it to `displayValue()`. */
  absence?: Absence;
}

/**
 * The value a summary may show for a valuation version.
 * - no valuation, or not reported (draft and anything short of final/published) → `draft`
 * - reported but the value does not exist yet → `not-calculated`
 * - otherwise the value (a real zero stays a zero).
 */
export function summaryValue(valuation: Pick<ValuationVersion, 'status'> | undefined, value: number | null | undefined): SummaryValue {
  if (!isReported(valuation)) return { absence: 'draft' };
  if (value === null || value === undefined || Number.isNaN(value)) return { absence: 'not-calculated' };
  return { value };
}

const RANK: Partial<Record<ValuationVersion['status'], number>> = { final: 2, published: 1 };

/**
 * The valuation a measurement "stands behind": a final one, else a published
 * one, else the first. INFER: the product has one concluded valuation per
 * measurement; which of several drafts leads is not specified.
 */
export function primaryValuation(m: Pick<Measurement, 'valuations'>): ValuationVersion | undefined {
  let best: ValuationVersion | undefined;
  for (const v of m.valuations) {
    if (!best || (RANK[v.status] ?? 0) > (RANK[best.status] ?? 0)) best = v;
  }
  return best;
}
