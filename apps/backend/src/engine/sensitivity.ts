/** A symmetric band around a concluded value: Lower = Mid × (1 − p), Upper = Mid × (1 + p). p is a fraction, 0 < p < 1. */
import { absent, isValue, value, type Value } from '../../../core/build/index.js';

export interface Band { lower: Value; mid: Value; upper: Value }

export function band(mid: Value, p: number | null): Band {
  if (p === null) { const a = absent('not-entered', 'no sensitivity percentage'); return { lower: a, mid, upper: a }; }
  if (!(p > 0 && p < 1)) { const a = absent('not-applicable', 'the percentage must be between 0 and 100%'); return { lower: a, mid, upper: a }; }
  if (!isValue(mid)) return { lower: mid, mid, upper: mid };
  return { lower: value(mid.value * (1 - p)), mid, upper: value(mid.value * (1 + p)) };
}
