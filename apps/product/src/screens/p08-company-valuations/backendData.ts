/**
 * The Valuation Summary rows from the backend's figures. The engine did the maths; this
 * only names rows and writes each `Value` as text: a number in $ thousands (the screen's
 * recorded unit), or the label of its absence (P5). A missing figure is never shown as a zero amount.
 */
import type { AllocationScenario, Value, ValuationSummaryDto, ValuationVersion } from '../../domain/index.js';
import { ABSENCE_LABEL, pct1 } from '../../domain/index.js';
import { usd } from '../../data/fixtures.js';
import type { SummaryRow } from './data.js';

/** A full-unit amount as "$ thousands" text. The unit change is formatting, not calculation. */
const THOUSAND = 1_000;
export const thousands = (v: Value): string => (v.kind === 'value' ? usd.format(Math.round(v.value / THOUSAND)) : ABSENCE_LABEL[v.absence]);
/** A fraction as a percentage ("60.0%"), or undefined when not entered. */
export const percent = (fraction: number | null): string | undefined => (fraction === null ? undefined : pct1(fraction * 100));

const METHODS = ['Waterfall', 'OPM'] as const;

export function approachRowsFromBackend(dto: ValuationSummaryDto): SummaryRow[] {
  const scenario = (method: string) => dto.scenarios.find((s) => s.method === method);
  const hasOpm = scenario('OPM') !== undefined;
  // The weighted figures sit under the last scenario column, as in the frame.
  const last = hasOpm ? 'opm' : 'waterfall';
  const forMethods = (get: (m: string) => string | undefined) => ({ waterfall: get(METHODS[0]), opm: get(METHODS[1]) });
  const tail = (text: string) => ({ [last]: text }) as Pick<SummaryRow, 'waterfall' | 'opm'>;

  return [
    { label: 'Valuation Approaches', type: 'subtotal', kind: 'calculated' },
    ...dto.approaches.filter((a) => !a.calibrated).map((a): SummaryRow => ({
      label: a.name, type: 'child', kind: 'editable',
      ev: thousands(a.enterpriseValue), equity: thousands(a.equity),
      ...forMethods((m) => { const sc = scenario(m); return sc ? percent(a.weights.find((w) => w.scenarioId === sc.id)?.weight ?? null) : undefined; }),
    })),
    { label: 'Scenario Equity Value', type: 'line-item', kind: 'calculated', ...forMethods((m) => { const s = scenario(m); return s ? thousands(s.equity) : undefined; }) },
    { label: 'Scenario Weighting/Probability', type: 'line-item', kind: 'editable', ...forMethods((m) => { const s = scenario(m); return s ? percent(s.probability) : undefined; }) },
    { label: 'Weighted Equity Value', type: 'line-item', kind: 'calculated', ...tail(thousands(dto.weightedEquity)) },
    { label: 'Debt', type: 'line-item', kind: 'calculated', ...tail(thousands(dto.debt)) },
    { label: 'Cash', type: 'line-item', kind: 'calculated', ...tail(thousands(dto.cash)) },
    { label: 'Weighted Enterprise Value', type: 'total', kind: 'total', ...tail(thousands(dto.weightedEnterpriseValue)) },
  ];
}

/**
 * The valuation version with the backend's scenarios and their probabilities, for the Equity
 * Allocation grid (which still takes percent weights). The rest of the version is unchanged.
 */
export function withBackendScenarios(v: ValuationVersion | undefined, dto: ValuationSummaryDto): ValuationVersion | undefined {
  if (!v) return v;
  const scenarios = dto.scenarios.flatMap((s): AllocationScenario[] =>
    (s.method === 'Waterfall' || s.method === 'OPM' || s.method === 'CSE') && s.probability !== null
      ? [{ id: s.id, method: s.method, weight: s.probability * PERCENT_OF_FRACTION }]
      : []);
  return { ...v, scenarios };
}
const PERCENT_OF_FRACTION = 100;
