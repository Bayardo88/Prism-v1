/** One approach in detail: the comparable rows and statistics, or the DCF schedule behind its enterprise value. */
import {
  absent, fail, fromNumber, ok, type ApproachDetailDto, type Principal, type Result, type Value,
} from '../../../core/build/index.js';
import type { Db } from '../db.js';
import { approachEv, subjectMetric, COMPS_TYPES, type ApproachSpec, type Metric } from '../engine/approachValue.js';
import { selectedMultiple, multiple, statistics, type Selection } from '../engine/comps.js';
import { dcf, wacc } from '../engine/dcf.js';
import { buildDcfInput, type DcfParams } from '../engine/dcfBuild.js';
import { company, periodsOf, subjectMetrics } from './data.js';
import { financialRow } from './versions.js';

interface ApproachRow extends DcfParams {
  id: string; valuation_id: string; type: string; name: string; calibrated: number;
  metric: string | null; selection: string | null; specified_multiple: number | null; entered_ev: number | null;
}
interface CompRow { id: string; name: string; ev: number | null; revenue: number | null; ebitda: number | null; enabled: number }

export function approachDetail(db: Db, p: Principal, valuationId: string, approachId: string): Result<ApproachDetailDto> {
  const a = db.prepare('SELECT * FROM approaches WHERE id = ? AND valuation_id = ?').get(approachId, valuationId) as ApproachRow | undefined;
  const v = db.prepare('SELECT company_id, measurement_date FROM valuations WHERE id = ?').get(valuationId) as { company_id: string; measurement_date: string } | undefined;
  if (!a || !v) return fail('not-found', 'Approach not found.');
  const c = company(db, p, v.company_id);
  if (!c.ok) return c;

  const periods = periodsOf(db, v.company_id, financialRow(db, v.company_id, v.measurement_date)?.uid);
  const subject = subjectMetrics(periods);
  const comps = db.prepare('SELECT id, name, ev, revenue, ebitda, enabled FROM comps WHERE approach_id = ? ORDER BY position').all(approachId) as unknown as CompRow[];
  const dcfInput = a.type === 'dcf' ? buildDcfInput(periods, v.measurement_date, a) : undefined;
  const spec: ApproachSpec = {
    type: a.type, metric: a.metric as Metric | null, selection: a.selection as ApproachSpec['selection'], specifiedMultiple: a.specified_multiple, enteredEv: a.entered_ev,
    comps: comps.map((r) => ({ ev: r.ev, revenue: r.revenue, ebitda: r.ebitda, enabled: r.enabled === 1 })), dcf: dcfInput,
  };
  const out: ApproachDetailDto = {
    approach: { id: a.id, type: a.type, name: a.name, calibrated: a.calibrated === 1 },
    enterpriseValue: approachEv(spec, subject),
  };

  if ((COMPS_TYPES as readonly string[]).includes(a.type) && a.metric && a.selection) {
    const useRevenue = a.metric.endsWith('revenue');
    const rows = comps.map((r) => ({ id: r.id, name: r.name, ev: r.ev, metric: useRevenue ? r.revenue : r.ebitda, enabled: r.enabled === 1 }));
    const stats = statistics(rows);
    const selection: Selection = a.selection === 'specified' ? { specified: a.specified_multiple } : (a.selection as 'median' | 'mean' | 'p25' | 'p75');
    out.comps = {
      metric: a.metric, subjectMetric: fromNumber(subjectMetric(a.metric as Metric, subject)), selection: a.selection,
      rows: comps.map((r, i) => ({ id: r.id, name: r.name, ev: fromNumber(r.ev), revenue: fromNumber(r.revenue), ebitda: fromNumber(r.ebitda), enabled: r.enabled === 1, multiple: multiple(rows[i]!.ev, rows[i]!.metric) })),
      statistics: stats, selectedMultiple: selectedMultiple(stats, selection),
    };
  }
  if (a.type === 'dcf') {
    const w: Value = wacc({ costOfEquity: a.cost_of_equity, costOfDebt: a.cost_of_debt, debtWeight: a.debt_weight, taxRate: a.tax_rate });
    if (!dcfInput) out.dcf = { wacc: w, stub: 0, periods: [], sumPresentValue: absent('not-calculated'), nolPresentValue: absent('not-calculated'), terminalValue: absent('not-calculated'), terminalPresentValue: absent('not-calculated'), issues: ['The DCF assumptions are incomplete.'] };
    else {
      const r = dcf(dcfInput);
      out.dcf = {
        wacc: w, stub: r.stub, periods: r.periods.map((x) => ({ end: x.end, ebit: x.ebit, fcf: x.fcf, cashFlow: x.cashFlow, discountPeriod: x.discountPeriod, discountFactor: x.discountFactor, presentValue: x.presentValue })),
        sumPresentValue: r.sumPresentValue, nolPresentValue: r.nolPresentValue, terminalValue: r.terminalValue, terminalPresentValue: r.terminalPresentValue, issues: r.issues,
      };
    }
  }
  return ok(out);
}
