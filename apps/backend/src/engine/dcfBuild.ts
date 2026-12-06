/** Builds a DCF input from stored financial periods and an approach's DCF assumptions (database-shaped rows). */
import { isValue } from '../../../core/build/index.js';
import { wacc, type DcfInput, type TerminalInput } from './dcf.js';

export interface PeriodRow {
  kind: string;
  period_end: string;
  is_projection: number;
  revenue: number | null;
  cost_of_sales: number | null;
  operating_expenses: number | null;
  depreciation: number | null;
  amortization: number | null;
  interest: number | null;
  other_expense: number | null;
  taxes: number | null;
  capex: number | null;
  intangibles: number | null;
  nwc: number | null;
  cash: number | null;
  debt: number | null;
}

export interface DcfParams {
  cost_of_equity: number | null;
  cost_of_debt: number | null;
  debt_weight: number | null;
  tax_rate: number | null;
  terminal_method: string | null;
  terminal_growth: number | null;
  terminal_multiple: number | null;
  nol_pre: number | null;
  nol_post: number | null;
}

/** EBITDA is revenue − cost of sales − operating expenses; null when any is missing. */
export const ebitdaOf = (p: PeriodRow): number | null =>
  p.revenue === null || p.cost_of_sales === null || p.operating_expenses === null ? null : p.revenue - p.cost_of_sales - p.operating_expenses;

export function buildDcfInput(periods: readonly PeriodRow[], measurementDate: string, p: DcfParams): DcfInput | undefined {
  const forecast = periods.filter((x) => x.kind === 'FY' && x.is_projection === 1).sort((a, b) => a.period_end.localeCompare(b.period_end));
  if (forecast.length === 0 || p.tax_rate === null) return undefined;
  const w = wacc({ costOfEquity: p.cost_of_equity, costOfDebt: p.cost_of_debt, debtWeight: p.debt_weight, taxRate: p.tax_rate });
  if (!isValue(w)) return undefined;
  let terminal: TerminalInput;
  if (p.terminal_method === 'multiple' && p.terminal_multiple !== null) terminal = { method: 'multiple', metric: 'ebitda', multiple: p.terminal_multiple };
  else if (p.terminal_method === 'perpetuity' && p.terminal_growth !== null) terminal = { method: 'perpetuity', growth: p.terminal_growth };
  else return undefined;
  const ltm = periods.find((x) => x.kind === 'LTM');
  return {
    measurementDate,
    taxRate: p.tax_rate,
    wacc: w.value,
    openingNwc: ltm?.nwc ?? null,
    nol: p.nol_pre !== null || p.nol_post !== null ? { pre: p.nol_pre ?? 0, post: p.nol_post ?? 0 } : undefined,
    terminal,
    periods: forecast.map((f) => ({
      end: f.period_end, revenue: f.revenue, ebitda: ebitdaOf(f), depreciation: f.depreciation, amortization: f.amortization,
      capex: f.capex, intangibles: f.intangibles, nwc: f.nwc,
    })),
  };
}
