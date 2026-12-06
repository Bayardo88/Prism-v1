import { describe, expect, it } from 'vitest';
import { absent, value } from '../../../core/build/index.js';
import { appliedEv, mean, median, multiple, percentile, selectedMultiple, statistics, weightedEv } from './comps.js';

const val = (v: { kind: string; value?: number }) => (v.kind === 'value' ? v.value : v.kind);

describe('percentile (inclusive, linear)', () => {
  // [1,2,3,4]: p25 rank 0.75 → 1.75; median rank 1.5 → 2.5; p75 rank 2.25 → 3.25
  it('interpolates between ranks', () => {
    expect(percentile([4, 1, 3, 2], 25)).toBe(1.75);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(percentile([1, 2, 3, 4], 75)).toBe(3.25);
    expect(percentile([1, 2, 3, 4], 0)).toBe(1);
    expect(percentile([1, 2, 3, 4], 100)).toBe(4);
  });
  it('has no answer for nothing, or for a bad percentile', () => {
    expect(percentile([], 50)).toBeUndefined();
    expect(percentile([1], 101)).toBeUndefined();
    expect(mean([])).toBeUndefined();
  });
  it('one value is every percentile', () => {
    expect(percentile([7], 25)).toBe(7);
  });
});

describe('multiples', () => {
  it('is EV over metric', () => expect(val(multiple(100, 10))).toBe(10));
  it('no multiple for a missing, zero or negative metric', () => {
    expect(multiple(100, null)).toMatchObject({ absence: 'not-entered' });
    expect(multiple(100, 0)).toMatchObject({ absence: 'not-applicable' });
    expect(multiple(100, -5)).toMatchObject({ absence: 'not-applicable' });
    expect(multiple(null, 10)).toMatchObject({ absence: 'not-entered' });
  });
});

describe('statistics', () => {
  // Enabled multiples 10, 8, 12 → sorted [8, 10, 12]: median 10, mean 10, p25 rank 0.5 → 9, p75 rank 1.5 → 11.
  const comps = [
    { id: 'a', ev: 100, metric: 10, enabled: true },
    { id: 'b', ev: 80, metric: 10, enabled: true },
    { id: 'c', ev: 120, metric: 10, enabled: true },
    { id: 'd', ev: 999, metric: 10, enabled: false }, // disabled: left out
    { id: 'e', ev: 50, metric: 0, enabled: true }, // no multiple: left out
  ];
  it('works the statistics by hand', () => {
    const s = statistics(comps);
    expect(s.count).toBe(3);
    expect([s.median, s.mean, s.p25, s.p75].map(val)).toEqual([10, 10, 9, 11]);
  });
  it('with nothing contributing, a statistic is not calculated, never 0', () => {
    const s = statistics([{ id: 'x', ev: 1, metric: 0, enabled: true }, { id: 'y', ev: 1, metric: 1, enabled: false }]);
    expect(s.count).toBe(0);
    expect(s.median).toMatchObject({ absence: 'not-calculated' });
    expect(s.mean).toMatchObject({ absence: 'not-calculated' });
  });
  it('selects a statistic or a specified multiple', () => {
    const s = statistics(comps);
    expect(val(selectedMultiple(s, 'p75'))).toBe(11);
    expect(val(selectedMultiple(s, { specified: 9.5 }))).toBe(9.5);
    expect(selectedMultiple(s, { specified: null })).toMatchObject({ absence: 'not-entered' });
  });
});

describe('applied EV and weighted EV', () => {
  it('applies the multiple to the metric: 50 × 10 = 500', () => {
    expect(val(appliedEv(50, value(10)))).toBe(500);
    expect(appliedEv(null, value(10))).toMatchObject({ absence: 'not-entered' });
    expect(appliedEv(50, absent('not-calculated'))).toMatchObject({ absence: 'not-calculated' });
  });
  it('weights the methods: 0.5 × 500 + 0.5 × 700 = 600', () => {
    expect(val(weightedEv([{ weight: 0.5, ev: value(500) }, { weight: 0.5, ev: value(700) }]))).toBe(600);
  });
  it('a total weight of zero is not calculated, never an EV of 0', () => {
    expect(weightedEv([{ weight: 0, ev: value(500) }])).toMatchObject({ absence: 'not-calculated' });
  });
  it('off-total weights are not calculated and not rescaled', () => {
    expect(weightedEv([{ weight: 0.5, ev: value(500) }, { weight: 0.4, ev: value(700) }])).toMatchObject({ absence: 'not-calculated' });
  });
  it('a zero-weight method needs no value; a weighted one does', () => {
    expect(val(weightedEv([{ weight: 1, ev: value(500) }, { weight: 0, ev: absent('not-entered') }]))).toBe(500);
    expect(weightedEv([{ weight: 1, ev: absent('not-entered') }])).toMatchObject({ absence: 'not-calculated' });
  });
});
