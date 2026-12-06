import { describe, expect, it } from 'vitest';
import { waterfall, type WfSecurity } from './waterfall.js';

const pay = (r: ReturnType<typeof waterfall>, id: string) => r.payouts.find((p) => p.id === id)!.amount;
const common = (shares = 100): WfSecurity => ({ id: 'c', kind: 'common', shares });
const pref = (o: Partial<WfSecurity> = {}): WfSecurity => ({ id: 'a', kind: 'preferred', shares: 50, preference: 40, seniority: 1, ...o });

describe('waterfall (worked by hand)', () => {
  it('a preference that is not worth converting is paid first: equity 100, A pref 40 → A 40, common 60', () => {
    const r = waterfall(100, [common(), pref()]);
    expect([pay(r, 'a'), pay(r, 'c')]).toEqual([40, 60]);
    expect(r.converted).toEqual([]);
    expect(r.commonPerShare).toBeCloseTo(0.6, 12);
  });
  it('converts when the as-converted share is larger: equity 400 → 400 ÷ 150 shares; A 133.33, common 266.67', () => {
    const r = waterfall(400, [common(), pref()]);
    expect(pay(r, 'a')).toBeCloseTo(400 / 3, 9);
    expect(pay(r, 'c')).toBeCloseTo(800 / 3, 9);
    expect(r.converted).toEqual(['a']);
  });
  it('senior preference is paid before junior: equity 50, B (senior, 30), A (junior, 40) → B 30, A 20, common 0', () => {
    const r = waterfall(50, [common(), pref({ id: 'a', seniority: 2, preference: 40 }), pref({ id: 'b', seniority: 1, preference: 30 })]);
    expect([pay(r, 'b'), pay(r, 'a'), pay(r, 'c')]).toEqual([30, 20, 0]);
  });
  it('equal rank shares pro rata to preference: equity 35, prefs 30 and 40 → 15 and 20', () => {
    const r = waterfall(35, [common(), pref({ id: 'a', preference: 40 }), pref({ id: 'b', preference: 30 })]);
    expect([pay(r, 'b'), pay(r, 'a'), pay(r, 'c')]).toEqual([15, 20, 0]);
  });
  it('participating preferred takes its preference and then shares: equity 100 → P 40 + 20 = 60, common 40', () => {
    const r = waterfall(100, [common(), pref({ id: 'p', participating: true })]);
    expect([pay(r, 'p'), pay(r, 'c')]).toEqual([60, 40]);
  });
  it('a participation cap stops it at the cap: cap 50 → P 50, common 50', () => {
    const r = waterfall(100, [common(), pref({ id: 'p', participating: true, participationCap: 50 })]);
    expect([pay(r, 'p'), pay(r, 'c')]).toEqual([50, 50]);
  });
  it('an in-the-money option is exercised and paid net of its strike: equity 100, 20 options at 0.5', () => {
    // exercised: 100 + 20 × 0.5 = 110 over 120 shares → 0.916667 a share
    const r = waterfall(100, [common(), { id: 'o', kind: 'option', shares: 20, strike: 0.5 }]);
    expect(r.exercised).toEqual(['o']);
    expect(pay(r, 'c')).toBeCloseTo(110 * (100 / 120), 9);
    expect(pay(r, 'o')).toBeCloseTo(20 * (110 / 120) - 10, 9);
  });
  it('an out-of-the-money option gets nothing: strike 5 against 1 a share', () => {
    const r = waterfall(100, [common(), { id: 'o', kind: 'option', shares: 20, strike: 5 }]);
    expect(r.exercised).toEqual([]);
    expect([pay(r, 'o'), pay(r, 'c')]).toEqual([0, 100]);
  });
  it('conversion uses the conversion rate: 2:1 converts at half the price', () => {
    // A: 50 shares × 2 = 100 as-converted; equity 400 → none-converted common price 3.6; 100 × 3.6 = 360 > 40 → converts; 400 ÷ 200 = 2 a share → A 200
    const r = waterfall(400, [common(), pref({ conversionRate: 2 })]);
    expect(pay(r, 'a')).toBeCloseTo(200, 9);
  });
  it('pays nothing at zero or negative equity', () => {
    expect(waterfall(0, [common(), pref()]).payouts.every((p) => p.amount === 0)).toBe(true);
    expect(waterfall(-5, [common(), pref()]).payouts.every((p) => p.amount === 0)).toBe(true);
  });
});

describe('waterfall invariants', () => {
  // A deterministic generator; the checks do not depend on the engine's own arithmetic.
  let seed = 0xc0ffee;
  const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  it('payouts are never negative and add up to the equity value', () => {
    for (let n = 0; n < 300; n++) {
      const equity = 1 + Math.floor(rand() * 1000);
      const secs: WfSecurity[] = [
        { id: 'c', kind: 'common', shares: 1 + Math.floor(rand() * 200) },
        { id: 'p1', kind: 'preferred', shares: 1 + Math.floor(rand() * 100), preference: Math.floor(rand() * 300), seniority: 1 + Math.floor(rand() * 2), conversionRate: 1 + Math.floor(rand() * 2), participating: rand() < 0.3, participationCap: rand() < 0.5 ? null : 100 + Math.floor(rand() * 400) },
        { id: 'p2', kind: 'preferred', shares: 1 + Math.floor(rand() * 100), preference: Math.floor(rand() * 300), seniority: 1 + Math.floor(rand() * 2) },
        { id: 'o', kind: 'option', shares: 1 + Math.floor(rand() * 50), strike: rand() * 5 },
      ];
      const r = waterfall(equity, secs);
      for (const p of r.payouts) expect(p.amount).toBeGreaterThanOrEqual(-1e-9);
      expect(r.payouts.reduce((s, p) => s + p.amount, 0)).toBeCloseTo(equity, 6);
    }
  });
});
