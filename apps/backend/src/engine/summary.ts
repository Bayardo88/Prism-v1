/**
 * The valuation summary engine: approaches → equity → scenario equity → weighted
 * equity → weighted enterprise value. Pure functions, no I/O.
 *
 *   Equity (approach)       = EV − Debt + Cash
 *   Scenario equity         = Σ Equity(approach) × weight(approach)    over included approaches
 *   Weighted equity         = Σ Scenario equity × probability(scenario)
 *   Weighted EV             = Weighted equity + Debt − Cash
 *
 * Rules (INFER; finance sign-off pending, see docs/backend/engine-notes.md):
 * - A calibrated approach is reference only: it carries no weight and is left out.
 * - Weights and probabilities are fractions. Included approach weights total 1, and so do
 *   scenario probabilities, within 1e-6. Off-total is reported as an issue and the figure
 *   that depends on it is `not-calculated`. Nothing is rescaled.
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
  weight: number | null;
  calibrated: boolean;
  enterpriseValue: number | null;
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
    const ev = num(a.enterpriseValue);
    let equity: Value;
    if (!isValue(ev)) equity = absent('not-calculated', 'no enterprise value entered');
    else if (!isValue(debt) || !isValue(cash)) equity = absent('not-calculated', 'debt or cash is not entered');
    else equity = value(ev.value - debt.value + cash.value);
    return { id: a.id, enterpriseValue: ev, equity };
  });

  // Scenario equity from the included approaches.
  const included = input.approaches.filter((a) => !a.calibrated);
  let scenarioEquity: Value;
  if (included.length === 0) {
    issues.push({ code: 'no-approaches', message: 'No approach is included in the valuation.' });
    scenarioEquity = absent('not-calculated', 'no approach is included');
  } else if (included.some((a) => a.weight === null)) {
    issues.push({ code: 'approach-weights', message: 'An approach has no weight entered.' });
    scenarioEquity = absent('not-calculated', 'an approach has no weight');
  } else {
    const total = included.reduce((t, a) => t + (a.weight as number), 0);
    if (offTotal(total)) {
      issues.push({ code: 'approach-weights', total, message: `Approach weights total ${pct(total)}, not 100%.` });
      scenarioEquity = absent('not-calculated', 'approach weights do not total 100%');
    } else {
      let acc = 0;
      let missing = false;
      for (const a of included) {
        const w = a.weight as number;
        if (w === 0) continue; // a zero weight needs no figure
        const r = approaches.find((x) => x.id === a.id)!;
        if (!isValue(r.equity)) { missing = true; break; }
        acc += r.equity.value * w;
      }
      scenarioEquity = missing ? absent('not-calculated', 'a weighted approach has no equity value') : value(acc);
    }
  }

  const scenarios: ScenarioResult[] = input.scenarios.map((s) => ({ id: s.id, equity: scenarioEquity }));

  // Weighted equity: the probability is always applied, one scenario or many.
  let weightedEquity: Value;
  if (input.scenarios.length === 0) {
    issues.push({ code: 'no-scenarios', message: 'No allocation scenario is defined.' });
    weightedEquity = absent('not-calculated', 'no allocation scenario');
  } else if (input.scenarios.some((s) => s.probability === null)) {
    issues.push({ code: 'scenario-probabilities', message: 'A scenario has no probability entered.' });
    weightedEquity = absent('not-calculated', 'a scenario has no probability');
  } else {
    const total = input.scenarios.reduce((t, s) => t + (s.probability as number), 0);
    if (offTotal(total)) {
      issues.push({ code: 'scenario-probabilities', total, message: `Scenario probabilities total ${pct(total)}, not 100%.` });
      weightedEquity = absent('not-calculated', 'scenario probabilities do not total 100%');
    } else if (!isValue(scenarioEquity)) {
      weightedEquity = scenarioEquity;
    } else {
      weightedEquity = value(input.scenarios.reduce((t, s) => t + scenarioEquity.value * (s.probability as number), 0));
    }
  }

  const weightedEnterpriseValue =
    isValue(weightedEquity) && isValue(debt) && isValue(cash)
      ? value(weightedEquity.value + debt.value - cash.value)
      : absent('not-calculated', isValue(weightedEquity) ? 'debt or cash is not entered' : 'weighted equity is not calculated');

  return { debt, cash, approaches, scenarios, weightedEquity, weightedEnterpriseValue, issues };
}
