/** Shapes that cross the API: the backend produces them, the product consumes them. Types only. */
import type { Value } from './value.js';

export type SummaryIssueCode = 'approach-weights' | 'scenario-probabilities' | 'no-approaches' | 'no-scenarios';
export interface SummaryIssue { code: SummaryIssueCode; message: string; total?: number; /** The scenario the issue belongs to, for approach weights. */ scenarioId?: string }

/** A valuation's summary: inputs echoed back, and every derived figure as a `Value`. Money is in full units. */
export interface ValuationSummaryDto {
  valuation: { id: string; companyId: string; name: string; status: string; currency: string; measurementDate: string };
  approaches: Array<{
    id: string; type: string; name: string; calibrated: boolean;
    /** The weight in each scenario, a fraction 0 to 1; null when not entered. */
    weights: Array<{ scenarioId: string; weight: number | null }>;
    enterpriseValue: Value; equity: Value;
  }>;
  scenarios: Array<{ id: string; method: string; probability: number | null; equity: Value }>;
  debt: Value; cash: Value;
  weightedEquity: Value; weightedEnterpriseValue: Value;
  issues: SummaryIssue[];
}

/** `weight` applies to every scenario unless `scenarioId` names one. */
export interface ApproachPatch { weight?: number | null; calibrated?: boolean; scenarioId?: string }
export interface ScenarioPatch { probability: number | null }

/* ---- Financials ---------------------------------------------------------------------------------- */

export interface PeriodDto {
  id: string;
  kind: 'FY' | 'LTM' | 'NTM';
  periodEnd: string;
  isProjection: boolean;
  revenue: Value; costOfSales: Value; operatingExpenses: Value; depreciation: Value; amortization: Value;
  interest: Value; otherExpense: Value; taxes: Value; capex: Value; intangibles: Value; nwc: Value; cash: Value; debt: Value;
  grossProfit: Value; ebitda: Value; ebit: Value; pretaxIncome: Value; netIncome: Value;
  grossMargin: Value; ebitdaMargin: Value; netMargin: Value;
  /** Fiscal years: against the previous year. LTM: against the trailing twelve months a year earlier. NTM: against LTM. */
  revenueGrowth: Value;
}
export interface FinancialsDto {
  company: { id: string; name: string; currency: string; fiscalYearEnd: { month: number; day: number }; asOf: string };
  periods: PeriodDto[];
}

/* ---- Cap table ----------------------------------------------------------------------------------- */

export interface SecurityDto {
  id: string; name: string; type: string;
  shares: Value; conversionRate: number; originalIssuePrice: Value; liquidationMultiple: number;
  seniority: number | null; participating: boolean; participationCap: Value; strike: Value;
  accruedDividends: Value; fullyDiluted: Value; currentOwnership: Value; fdOwnership: Value; liquidationPreference: Value;
}
export interface FundHoldingDto {
  fundId: string; fundName: string; securityId: string;
  shares: Value; asConverted: Value; ownership: Value; invested: Value; investedOn: string;
}
export interface CapTableDto {
  company: { id: string; name: string; currency: string };
  asOf: string;
  securities: SecurityDto[];
  totalFullyDiluted: Value; totalOutstanding: Value;
  holdings: FundHoldingDto[];
}

/* ---- Waterfall and returns ----------------------------------------------------------------------- */

export interface PayoutDto { securityId: string; name: string; amount: Value; perShare: Value }
export interface FundReturnDto { fundId: string; fundName: string; invested: Value; proceeds: Value; moic: Value; irr: Value; /** As-converted shares over total fully diluted shares. */ ownership: Value }
export interface WaterfallDto {
  company: { id: string; name: string; currency: string };
  asOf: string;
  /** The equity value distributed: the weighted equity of the valuation, or the `equity` you asked for. */
  equity: Value;
  equitySource: 'valuation' | 'requested';
  /** Exit enterprise value = equity + debt − cash, with cash and debt from the LTM balance sheet. */
  enterpriseValue: Value;
  cash: Value;
  debt: Value;
  /** What all the firm's funds receive in total. */
  firmProceeds: Value;
  payouts: PayoutDto[];
  commonPerShare: Value;
  converted: string[];
  exercised: string[];
  returns: FundReturnDto[];
}

/* ---- Approach detail ----------------------------------------------------------------------------- */

export interface CompDto { id: string; name: string; ev: Value; revenue: Value; ebitda: Value; enabled: boolean; multiple: Value }
export interface DcfPeriodDto {
  end: string; ebit: Value; fcf: Value; cashFlow: Value; discountPeriod: number; discountFactor: number; presentValue: Value;
}
export interface ApproachDetailDto {
  approach: { id: string; type: string; name: string; calibrated: boolean };
  /** Comparable approaches. */
  comps?: {
    metric: string; subjectMetric: Value; selection: string;
    rows: CompDto[];
    statistics: { count: number; median: Value; mean: Value; p25: Value; p75: Value };
    selectedMultiple: Value;
  };
  dcf?: {
    wacc: Value; stub: number; periods: DcfPeriodDto[];
    sumPresentValue: Value; nolPresentValue: Value; terminalValue: Value; terminalPresentValue: Value; issues: string[];
  };
  enterpriseValue: Value;
}

/* ---- Supporting data ----------------------------------------------------------------------------- */

export interface DocumentDto { id: string; companyId: string; name: string; kind: string; addedOn: string; sizeKb: number; status: string }
export interface AuditEntryDto { id: string; companyId: string | null; companyName: string | null; userId: string; userName: string; action: string; entity: string; at: string }
export interface UserDto { id: string; name: string; email: string; role: string; grants: Array<{ scopeType: string; scopeId: string; level: string }> }
export interface CompGroupDto { id: string; name: string; companies: Array<{ id: string; name: string }> }
export interface NavPointDto { date: string; navPerShare: number }
