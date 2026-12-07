import { describe, expect, it } from 'vitest';
import { absent, value } from '../../../core/build/index.js';
import { band } from './sensitivity.js';

const val = (v: { kind: string; value?: number }) => (v.kind === 'value' ? v.value : v.kind);

describe('range sensitivity', () => {
  it('Lower = Mid × (1 − p), Upper = Mid × (1 + p): 1000 at 10% is 900 and 1100', () => {
    const b = band(value(1000), 0.1);
    expect([b.lower, b.mid, b.upper].map(val)).toEqual([900, 1000, 1100]);
  });
  it('a percentage outside (0, 1) is not applicable; none is not entered', () => {
    expect(band(value(1000), 0).lower).toMatchObject({ absence: 'not-applicable' });
    expect(band(value(1000), 1).upper).toMatchObject({ absence: 'not-applicable' });
    expect(band(value(1000), null).lower).toMatchObject({ absence: 'not-entered' });
  });
  it('an absent mid-point passes through, never a band around 0', () => {
    const b = band(absent('not-calculated'), 0.1);
    expect(b.lower).toMatchObject({ absence: 'not-calculated' });
    expect(b.upper).toMatchObject({ absence: 'not-calculated' });
  });
});
