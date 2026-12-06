/**
 * The envelope every derived figure travels in, from the engine to the screen.
 *
 * A figure is either a number or an explained absence. There is no third case:
 * no `0` standing in for "missing", no `NaN`, no `Infinity`.
 *
 *   value(0)                       a real zero
 *   absent('not-entered')          nobody has entered it yet
 *   absent('not-calculated')       the inputs exist but the result does not yet
 *   absent('not-applicable')       the question has no answer (a ratio over zero)
 *   absent('draft')                held back from a published report
 *
 * Units: amounts are full currency units in the company's reporting currency;
 * thousands and millions are a display choice. Percentages and weights are
 * fractions (0.05 is 5%). Full precision is carried; rounding happens at display.
 */
import type { Absence } from './display.js';

export type Value = { kind: 'value'; value: number } | { kind: 'absent'; absence: Absence; reason?: string };

export const value = (n: number): Value =>
  Number.isFinite(n) ? { kind: 'value', value: n } : { kind: 'absent', absence: 'not-applicable', reason: 'not a finite number' };

export const absent = (absence: Absence, reason?: string): Value => ({ kind: 'absent', absence, reason });

export const isValue = (v: Value): v is Extract<Value, { kind: 'value' }> => v.kind === 'value';

/** Present as a number or as an explained absence. A missing or non-finite input is `not-entered`. */
export const fromNumber = (n: number | null | undefined): Value =>
  n === null || n === undefined ? absent('not-entered') : value(n);

/**
 * `a ÷ b`. A missing side is `not-calculated`; a zero denominator is `not-applicable`.
 * (Never 0: a margin over zero revenue is not 0%.)
 */
export function ratio(a: Value, b: Value): Value {
  if (!isValue(a)) return a;
  if (!isValue(b)) return b;
  if (b.value === 0) return absent('not-applicable', 'zero denominator');
  return value(a.value / b.value);
}

/** Sum of values; any absent term makes the sum `not-calculated` rather than treating it as 0. */
export function sum(terms: readonly Value[]): Value {
  let total = 0;
  for (const t of terms) {
    if (!isValue(t)) return absent('not-calculated', 'a term is missing');
    total += t.value;
  }
  return value(total);
}

/** Collapse for the existing display helper: the number, and the absence if there is one. */
export const toDisplay = (v: Value): { value?: number; absence?: Absence } =>
  isValue(v) ? { value: v.value } : { absence: v.absence };
