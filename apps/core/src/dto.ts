/** Shapes that cross the API: the backend produces them, the product consumes them. Types only. */
import type { VersionKind } from './model.js';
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
  version: VersionRefDto;
  company: { id: string; name: string; currency: string; fiscalYearEnd: { month: number; day: number }; asOf: string };
  periods: PeriodDto[];
}

/* ---- Cap table ----------------------------------------------------------------------------------- */

export interface SecurityDto {
  id: string; name: string; type: string; investmentDate: string | null;
  shares: Value; conversionRate: number; originalIssuePrice: Value; liquidationMultiple: number;
  seniority: number | null; participating: boolean; participationCap: Value; strike: Value;
  accruedDividends: Value; fullyDiluted: Value; currentOwnership: Value; fdOwnership: Value; liquidationPreference: Value;
}
export interface FundHoldingDto {
  fundId: string; fundName: string; securityId: string;
  shares: Value; asConverted: Value; ownership: Value; invested: Value; investedOn: string;
}
export interface CapTableDto {
  /** The cap-table version shown, with the fund ownership version paired to it and its revision. */
  version: CapTableVersionDto;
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
  /** The cap table the waterfall distributes over. */
  capTableVersion: CapTableVersionDto;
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

/* ---- Versions ------------------------------------------------------------------------------------ */

/** Which measurement and versions a read is about. Each part is optional: the latest measurement and the first version of each kind. */
export interface VersionContext { measurement?: string; financial?: string; capTable?: string }

export interface VersionRefDto { key: string; name: string; scenario: string }
export interface CapTableVersionDto extends VersionRefDto {
  /** The Fund Ownership version paired 1:1 with this cap table. */
  ownership: { key: string; name: string };
  /** Bumps on every save of the securities or the paired ownership. A save must quote the one it read. */
  revision: number;
}
export interface VersionsDto {
  measurements: Array<{ date: string; marketDate: string }>;
  /** The measurement the lists below belong to. */
  measurement: string;
  financials: VersionRefDto[];
  capTables: CapTableVersionDto[];
  valuations: Array<{ id: string; name: string; status: string }>;
}

/* ---- Writes -------------------------------------------------------------------------------------- */

export const SECURITY_TYPES = ['common', 'preferred', 'option', 'warrant', 'unissued-options', 'note'] as const;

/** A security as the Cap Table editor sends it. Fields it leaves out are kept as they are (a known id) or blank (a new one). */
export interface SecurityEdit {
  /** Known: update. Absent: insert. A stored id that is not sent is deleted. */
  id?: string;
  name: string;
  type: string;
  investmentDate?: string | null;
  shares?: number | null;
  conversionRate?: number | null;
  originalIssuePrice?: number | null;
  liquidationMultiple?: number | null;
  strike?: number | null;
  seniority?: number | null;
  participating?: boolean;
  participationCap?: number | null;
  dividendRate?: number | null;
  dividendPeriods?: number | null;
  dividendPik?: boolean;
}
export interface SaveSecuritiesBody { measurement?: string; revision: number; securities: SecurityEdit[] }

export interface PositionEdit { securityId: string; fundId: string; shares: number; invested: number; investedOn: string }
export interface SavePositionsBody { measurement?: string; revision: number; positions: PositionEdit[] }

export interface CloneVersionBody { kind: VersionKind; fromKey: string; name: string; measurement?: string }
export interface CloneVersionDto { kind: VersionKind; key: string; name: string; ownership?: { key: string; name: string } }
