/** Shapes that cross the API: the backend produces them, the product consumes them. Types only. */
import type { Value } from './value.js';

export type SummaryIssueCode = 'approach-weights' | 'scenario-probabilities' | 'no-approaches' | 'no-scenarios';
export interface SummaryIssue { code: SummaryIssueCode; message: string; total?: number }

/** A valuation's summary: inputs echoed back, and every derived figure as a `Value`. Money is in full units. */
export interface ValuationSummaryDto {
  valuation: { id: string; companyId: string; name: string; status: string; currency: string; measurementDate: string };
  approaches: Array<{
    id: string; type: string; name: string; calibrated: boolean;
    /** A fraction, 0 to 1. Null when not entered. */
    weight: number | null;
    enterpriseValue: Value; equity: Value;
  }>;
  scenarios: Array<{ id: string; method: string; probability: number | null; equity: Value }>;
  debt: Value; cash: Value;
  weightedEquity: Value; weightedEnterpriseValue: Value;
  issues: SummaryIssue[];
}

export interface ApproachPatch { weight?: number | null; calibrated?: boolean }
export interface ScenarioPatch { probability: number | null }
