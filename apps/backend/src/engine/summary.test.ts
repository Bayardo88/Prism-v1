import { describe, expect, it } from 'vitest';
import { absent, value } from '../../../core/build/index.js';
import { summarise, type SummaryInput } from './summary.js';

/**
 * Hand-worked cases (docs/backend/seam-inventory.md §3). The expected numbers are
 * worked on paper, not produced by running the engine.
 *
 *   Equity(GPC)  = 168,000,000 − 20,000,000 + 8,000,000 = 156,000,000
 *   Equity(M&A)  = 160,750,000 − 20,000,000 + 8,000,000 = 148,750,000
 *   Scenario     = 0.6 × 156,000,000 + 0.4 × 148,750,000 = 93,600,000 + 59,500,000 = 153,100,000
 *   Weighted EV  = 153,100,000 + 20,000,000 − 8,000,000 = 165,100,000
 */
const S1 = 's1';
const ap = (id: string, name: string, ev: number | null, weight: number | null, calibrated = false) =>
  ({ id, type: id, name, calibrated, enterpriseValue: ev === null ? absent('not-entered') : value(ev), weights: { [S1]: weight } });
const base: SummaryInput = {
  debt: 20_000_000,
  cash: 8_000_000,
  approaches: [ap('gpc', 'GPC', 168_000_000, 0.6), ap('ma', 'M&A Comps', 160_750_000, 0.4)],
  scenarios: [{ id: S1, method: 'Waterfall', probability: 1 }],
};
const val = (v: { kind: string; value?: number }) => (v.kind === 'value' ? v.value : v.kind);

describe('valuation summary engine', () => {
  it('works the Cohesity case by hand', () => {
    const r = summarise(base);
    expect(val(r.approaches[0]!.equity)).toBe(156_000_000);
    expect(val(r.approaches[1]!.equity)).toBe(148_750_000);
    expect(val(r.scenarios[0]!.equity)).toBe(153_100_000);
    expect(val(r.weightedEquity)).toBe(153_100_000);
    expect(val(r.weightedEnterpriseValue)).toBe(165_100_000);
    expect(r.issues).toEqual([]);
  });

  it('reports off-total approach weights and does not calculate or rescale', () => {
    const r = summarise({ ...base, approaches: [ap('gpc', 'GPC', 168_000_000, 0.5), base.approaches[1]!] });
    expect(r.issues[0]).toMatchObject({ code: 'approach-weights' });
    expect(r.issues[0]!.message).toBe('Approach weights total 90.0%, not 100%.');
    expect(val(r.weightedEquity)).toBe('absent');
    expect(r.weightedEquity).toMatchObject({ absence: 'not-calculated' });
  });

  it('accepts weights that are 1 only within floating-point tolerance (0.1 + 0.2 + 0.7)', () => {
    const r = summarise({
      ...base,
      approaches: [ap('a', 'A', 168_000_000, 0.2), ap('b', 'B', 168_000_000, 0.7), ap('c', 'C', 168_000_000, 0.1)],
    });
    expect(r.issues).toEqual([]);
    expect(val(r.weightedEquity)).toBe(156_000_000);
  });

  it('leaves a calibrated approach out and does not count its weight', () => {
    const r = summarise({
      ...base,
      approaches: [ap('gpc', 'GPC', 168_000_000, 1), ap('ma', 'M&A Comps', 160_750_000, 0.4, true)],
    });
    expect(r.issues).toEqual([]);
    expect(val(r.weightedEquity)).toBe(156_000_000);
  });

  it('always applies the scenario probability, even for a single scenario, and reports it when off-total', () => {
    const r = summarise({ ...base, scenarios: [{ id: 's1', method: 'Waterfall', probability: 0.8 }] });
    expect(r.issues[0]).toMatchObject({ code: 'scenario-probabilities', total: 0.8 });
    expect(r.weightedEquity).toMatchObject({ absence: 'not-calculated' });
  });

  it('applies probabilities across scenarios (the same mix in both gives the same scenario equity)', () => {
    const r = summarise({
      ...base,
      approaches: [
        { ...ap('gpc', 'GPC', 168_000_000, 0.6), weights: { s1: 0.6, s2: 0.6 } },
        { ...ap('ma', 'M&A Comps', 160_750_000, 0.4), weights: { s1: 0.4, s2: 0.4 } },
      ],
      scenarios: [{ id: 's1', method: 'Waterfall', probability: 0.75 }, { id: 's2', method: 'OPM', probability: 0.25 }],
    });
    // 153,100,000 × (0.75 + 0.25)
    expect(val(r.weightedEquity)).toBe(153_100_000);
  });

  it('never turns a missing enterprise value into zero', () => {
    const r = summarise({ ...base, approaches: [ap('gpc', 'GPC', null, 0.6), base.approaches[1]!] });
    expect(r.approaches[0]!.enterpriseValue).toMatchObject({ absence: 'not-entered' });
    expect(r.approaches[0]!.equity).toMatchObject({ absence: 'not-calculated' });
    expect(r.weightedEquity).toMatchObject({ absence: 'not-calculated' });
  });

  it('keeps a real zero: zero debt and a zero-weight approach with no figure', () => {
    const r = summarise({
      ...base,
      debt: 0,
      approaches: [ap('gpc', 'GPC', 168_000_000, 1), ap('ma', 'M&A Comps', null, 0)],
    });
    // 168,000,000 − 0 + 8,000,000
    expect(val(r.weightedEquity)).toBe(176_000_000);
  });

  it('treats missing debt as not entered, not zero', () => {
    const r = summarise({ ...base, debt: null });
    expect(r.debt).toMatchObject({ absence: 'not-entered' });
    expect(r.weightedEquity).toMatchObject({ absence: 'not-calculated' });
  });

  it('weights are per scenario: each scenario has its own mix, and probabilities combine them', () => {
    // Waterfall scenario 100% GPC (156,000,000), OPM scenario 100% M&A (148,750,000), probabilities 75/25:
    // 0.75 × 156,000,000 + 0.25 × 148,750,000 = 117,000,000 + 37,187,500 = 154,187,500
    const r = summarise({
      ...base,
      approaches: [
        { ...ap('gpc', 'GPC', 168_000_000, 1), weights: { w: 1, o: 0 } },
        { ...ap('ma', 'M&A Comps', 160_750_000, 0), weights: { w: 0, o: 1 } },
      ],
      scenarios: [{ id: 'w', method: 'Waterfall', probability: 0.75 }, { id: 'o', method: 'OPM', probability: 0.25 }],
    });
    expect(r.scenarios.map((s) => val(s.equity))).toEqual([156_000_000, 148_750_000]);
    expect(val(r.weightedEquity)).toBe(154_187_500);
  });

  it('an off-total mix in one scenario names that scenario and blocks the weighted figure', () => {
    const r = summarise({
      ...base,
      approaches: [
        { ...ap('gpc', 'GPC', 168_000_000, 1), weights: { w: 1, o: 0.5 } },
        { ...ap('ma', 'M&A Comps', 160_750_000, 0), weights: { w: 0, o: 0.3 } },
      ],
      scenarios: [{ id: 'w', method: 'Waterfall', probability: 0.5 }, { id: 'o', method: 'OPM', probability: 0.5 }],
    });
    expect(r.issues[0]).toMatchObject({ code: 'approach-weights', scenarioId: 'o', message: 'Approach weights total 80.0%, not 100% in the OPM scenario.' });
    expect(r.scenarios[0]!.equity).toMatchObject({ kind: 'value' });
    expect(r.scenarios[1]!.equity).toMatchObject({ absence: 'not-calculated' });
    expect(r.weightedEquity).toMatchObject({ absence: 'not-calculated' });
  });

  it('reports no approaches and no scenarios', () => {
    expect(summarise({ ...base, approaches: [] }).issues.map((i) => i.code)).toContain('no-approaches');
    expect(summarise({ ...base, scenarios: [] }).issues.map((i) => i.code)).toContain('no-scenarios');
  });
});
