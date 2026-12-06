/**
 * The scenario sheet's columns from the backend's waterfall response. The engine derived every figure (exit
 * enterprise value, cash, debt, equity, firm proceeds); this only restates them in millions, the sheet's unit,
 * or as the reason there is none (P5). A reporting-currency column keeps the layout `scenarioFor` set up and is
 * scaled by that column's illustrative rate (the FX source is an open question, P1).
 */
import type { Value, WaterfallDto } from '../../domain/index.js';
import type { Figure, ScenarioColumn } from './ScenarioGrid.js';

const MILLION = 1_000_000;

/** A full-unit amount as millions of the column's currency, or its absence. */
export const inMillions = (v: Value, scale = 1): Figure => (v.kind === 'value' ? (v.value / MILLION) * scale : v.absence);

export function scenarioFromBackend(local: ScenarioColumn[], dto: WaterfallDto): ScenarioColumn[] {
  // With two columns the first is the company's own reporting currency, valued at 1 ÷ the second column's rate.
  const ownScale = local.length > 1 && local[1]!.fxRate > 0 ? 1 / local[1]!.fxRate : 1;
  return local.map((c, i) => {
    const k = local.length > 1 && i === 0 ? ownScale : 1;
    return {
      ...c,
      exitEnterpriseValue: inMillions(dto.enterpriseValue, k),
      cash: inMillions(dto.cash, k),
      debt: inMillions(dto.debt, k),
      exitEquityValue: inMillions(dto.equity, k),
      firmProceeds: inMillions(dto.firmProceeds, k),
    };
  });
}
