/**
 * The enterprise value of one approach, derived from its stored inputs.
 *
 *   gpc / ma-comps / transaction-comps   subject metric × the selected multiple
 *                                        (a statistic of the enabled comparables, or a specified multiple)
 *   dcf                                  the discounted cash flow (engine/dcf.ts)
 *   external / ssv / backsolve           an enterprise value entered by the user
 *
 * Nothing is stored for the derived value: a changed comparable or assumption changes it on the next read.
 */
import { absent, value, type Value } from '../../../core/build/index.js';
import { appliedEv, selectedMultiple, statistics, type CompInput, type Selection } from './comps.js';
import { dcf, type DcfInput } from './dcf.js';

export type Metric = 'ltm-revenue' | 'ntm-revenue' | 'ltm-ebitda' | 'ntm-ebitda';
export const METRICS: readonly Metric[] = ['ltm-revenue', 'ntm-revenue', 'ltm-ebitda', 'ntm-ebitda'];
export const COMPS_TYPES = ['gpc', 'ma-comps', 'transaction-comps'] as const;
export const ENTERED_TYPES = ['external', 'ssv', 'backsolve'] as const;

export interface SubjectMetrics { ltmRevenue: number | null; ntmRevenue: number | null; ltmEbitda: number | null; ntmEbitda: number | null }

export interface ApproachSpec {
  type: string;
  metric: Metric | null;
  selection: 'median' | 'mean' | 'p25' | 'p75' | 'specified' | null;
  specifiedMultiple: number | null;
  enteredEv: number | null;
  comps: readonly { ev: number | null; revenue: number | null; ebitda: number | null; enabled: boolean }[];
  /** Built by the caller from the financial periods and the DCF assumptions. */
  dcf?: DcfInput;
}

export const subjectMetric = (m: Metric, s: SubjectMetrics): number | null =>
  ({ 'ltm-revenue': s.ltmRevenue, 'ntm-revenue': s.ntmRevenue, 'ltm-ebitda': s.ltmEbitda, 'ntm-ebitda': s.ntmEbitda })[m];

export function approachEv(spec: ApproachSpec, subject: SubjectMetrics): Value {
  if ((COMPS_TYPES as readonly string[]).includes(spec.type)) {
    if (spec.metric === null) return absent('not-entered', 'no metric chosen');
    if (spec.selection === null) return absent('not-entered', 'no multiple selected');
    const useRevenue = spec.metric.endsWith('revenue');
    const comps: CompInput[] = spec.comps.map((c, i) => ({ id: String(i), ev: c.ev, metric: useRevenue ? c.revenue : c.ebitda, enabled: c.enabled }));
    const selection: Selection = spec.selection === 'specified' ? { specified: spec.specifiedMultiple } : spec.selection;
    const mult = selectedMultiple(statistics(comps), selection);
    return appliedEv(subjectMetric(spec.metric, subject), mult);
  }
  if (spec.type === 'dcf') {
    if (!spec.dcf) return absent('not-calculated', 'no forecast to discount');
    return dcf(spec.dcf).enterpriseValue;
  }
  if ((ENTERED_TYPES as readonly string[]).includes(spec.type)) {
    return spec.enteredEv === null ? absent('not-entered', 'no enterprise value entered') : value(spec.enteredEv);
  }
  return absent('not-applicable', `no valuation rule for ${spec.type}`);
}
