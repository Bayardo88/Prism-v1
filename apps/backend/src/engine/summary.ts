/**
 * The valuation summary engine: approaches → equity → scenario equity → weighted
 * equity → weighted enterprise value. Pure functions, no I/O.
 *
 *   Equity (approach)       = EV − Debt + Cash
 *   Scenario equity (c)     = Σ Equity(approach) × weight(approach, c)    over included approaches
 *   Weighted equity         = Σ Scenario equity(c) × probability(c)
 *   Weighted EV             = Weighted equity + Debt − Cash
 *
 * Rules (INFER; finance sign-off pending, see docs/backend/engine-notes.md):
 * - A calibrated approach is reference only: it carries no weight and is left out.
 * - Weights are per scenario. Weights and probabilities are fractions. Included approach weights total 1 in
 *   each scenario, and so do scenario probabilities, within 1e-6. Off-total is reported as an issue and the
 *   figure that depends on it is `not-calculated`. Nothing is rescaled.
 * - A scenario probability is always applied, including when there is only one scenario.
 * - A missing input is an explained absence, never 0. A real zero stays a zero.
 * - Money is in full units of the valuation's reporting currency.
 */
import { absent, isValue, value, type SummaryIssue, type Value } from '../../../core/build/index.js';

export const WEIGHT_TOLERANCE = 1e-6;

export interface ApproachInput {
  id: string;
  type: string;
  name: string;
  calibrated: boolean;
  /** Already derived by the engine (comps, DCF) or entered by the user. */
  enterpriseValue: Value;
  /** The weight in each scenario, by scenario id. A missing key or null is "not entered". */
  weights: Readonly<Record<string, number | null | undefined>>;
}
export interface ScenarioInput { id: string; method: string; probability: number | null }
export interface SummaryInput {
  debt: number | null;
  cash: number | null;
  approaches: readonly ApproachInput[];
  scenarios: readonly ScenarioInput[];
}

export interface ApproachResult { id: string; enterpriseValue: Value; equity: Value }
export interface ScenarioResult { id: string; equity: Value }
export interface SummaryResult {
  debt: Value;
  cash: Value;
  approaches: ApproachResult[];
  scenarios: ScenarioResult[];
  weightedEquity: Value;
  weightedEnterpriseValue: Value;
  issues: SummaryIssue[];
}

const num = (n: number | null): Value => (n === null ? absent('not-entered') : value(n));
const pct = (t: number) => `${(Math.round(t * 1e6) / 1e4).toFixed(1)}%`;
const offTotal = (total: number) => Math.abs(total - 1) > WEIGHT_TOLERANCE;

export function summarise(input: SummaryInput): SummaryResult {
  const debt = num(input.debt);
  const cash = num(input.cash);
  const issues: SummaryIssue[] = [];

  const approaches: ApproachResult[] = input.approaches.map((a) => {
    const ev = a.enterpriseValue;
    let equity: Value;
    if (!isValue(ev)) equity = absent('not-calculated', ev.reason ?? 'no enterprise value');
    else if (!isValue(debt) || !isValue(cash)) equity = absent('not-calculated', 'debt or cash is not entered');
    else equity = value(ev.value - debt.value + cash.value);
    return { id: a.id, enterpriseValue: ev, equity };
  });

  const included = input.approaches.filter((a) => !a.calibrated);
  if (included.length === 0) issues.push({ code: 'no-approaches', message: 'No approach is included in the valuation.' });
  if (input.scenarios.length === 0) issues.push({ code: 'no-scenarios', message: 'No allocation scenario is defined.' });

  // Scenario equity, one per scenario, from that scenario's approach weights.
  const scenarios: ScenarioResult[] = input.scenarios.map((s) => {
    if (included.length === 0) return { id: s.id, equity: absent('not-calculated', 'no approach is included') };
    const ws = included.map((a) => a.weights[s.id]);
    if (ws.some((w) => w === null || w === undefined)) {
      issues.push({ code: 'approach-weights', scenarioId: s.id, message: `An approach has no weight in the ${s.method} scenario.` });
      return { id: s.id, equity: absent('not-calculated', 'an approach has no weight') };
    }
    const total = (ws as number[]).reduce((t, w) => t + w, 0);
    if (offTotal(total)) {
      issues.push({ code: 'approach-weights', scenarioId: s.id, total, message: `Approach weights total ${pct(total)}, not 100%${input.scenarios.length > 1 ? ` in the ${s.method} scenario` : ''}.` });
      return { id: s.id, equity: absent('not-calculated', 'approach weights do not total 100%') };
    }
    let acc = 0;
    for (const a of included) {
      const w = a.weights[s.id] as number;
      if (w === 0) continue; // a zero weight needs no figure
      const r = approaches.find((x) => x.id === a.id)!;
      if (!isValue(r.equity)) return { id: s.id, equity: absent('not-calculated', 'a weighted approach has no equity value') };
      acc += r.equity.value * w;
    }
    return { id: s.id, equity: value(acc) };
  });

  // Weighted equity: the probability is always applied, one scenario or many.
  let weightedEquity: Value;
  if (input.scenarios.length === 0) {
    weightedEquity = absent('not-calculated', 'no allocation scenario');
  } else if (input.scenarios.some((s) => s.probability === null)) {
    issues.push({ code: 'scenario-probabilities', message: 'A scenario has no probability entered.' });
    weightedEquity = absent('not-calculated', 'a scenario has no probability');
  } else {
    const total = input.scenarios.reduce((t, s) => t + (s.probability as number), 0);
    if (offTotal(total)) {
      issues.push({ code: 'scenario-probabilities', total, message: `Scenario probabilities total ${pct(total)}, not 100%.` });
      weightedEquity = absent('not-calculated', 'scenario probabilities do not total 100%');
    } else if (scenarios.some((s) => !isValue(s.equity))) {
      weightedEquity = absent('not-calculated', 'a scenario equity value is not calculated');
    } else {
      weightedEquity = value(input.scenarios.reduce((t, s, i) => t + (scenarios[i]!.equity as { value: number }).value * (s.probability as number), 0));
    }
  }

  const weightedEnterpriseValue =
    isValue(weightedEquity) && isValue(debt) && isValue(cash)
      ? value(weightedEquity.value + debt.value - cash.value)
      : absent('not-calculated', isValue(weightedEquity) ? 'debt or cash is not entered' : 'weighted equity is not calculated');

  return { debt, cash, approaches, scenarios, weightedEquity, weightedEnterpriseValue, issues };
}
