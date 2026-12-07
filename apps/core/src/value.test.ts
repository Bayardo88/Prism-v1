import { describe, expect, it } from 'vitest';
import { absent, fromNumber, isValue, ratio, sum, toDisplay, value } from './value.js';

describe('Value envelope', () => {
  it('keeps a real zero as a value', () => {
    expect(value(0)).toEqual({ kind: 'value', value: 0 });
  });
  it('never carries NaN or Infinity', () => {
    expect(isValue(value(NaN))).toBe(false);
    expect(isValue(value(Infinity))).toBe(false);
    expect(value(NaN)).toMatchObject({ kind: 'absent', absence: 'not-applicable' });
  });
  it('treats null and undefined as not entered, never as 0', () => {
    expect(fromNumber(undefined)).toMatchObject({ absence: 'not-entered' });
    expect(fromNumber(null)).toMatchObject({ absence: 'not-entered' });
    expect(fromNumber(0)).toEqual({ kind: 'value', value: 0 });
  });
  it('a ratio over zero is not applicable, not 0 and not Infinity', () => {
    expect(ratio(value(5), value(0))).toMatchObject({ kind: 'absent', absence: 'not-applicable' });
    expect(ratio(value(0), value(4))).toEqual({ kind: 'value', value: 0 });
    expect(ratio(value(6), value(4))).toEqual({ kind: 'value', value: 1.5 });
  });
  it('a ratio with a missing side stays absent', () => {
    expect(ratio(absent('not-entered'), value(2))).toMatchObject({ absence: 'not-entered' });
    expect(ratio(value(2), absent('draft'))).toMatchObject({ absence: 'draft' });
  });
  it('a sum with a missing term is not calculated, not a partial total', () => {
    expect(sum([value(1), value(2)])).toEqual({ kind: 'value', value: 3 });
    expect(sum([value(1), absent('not-entered')])).toMatchObject({ absence: 'not-calculated' });
    expect(sum([])).toEqual({ kind: 'value', value: 0 });
  });
  it('maps onto displayValue arguments', () => {
    expect(toDisplay(value(3))).toEqual({ value: 3 });
    expect(toDisplay(absent('draft'))).toEqual({ absence: 'draft' });
  });
});
