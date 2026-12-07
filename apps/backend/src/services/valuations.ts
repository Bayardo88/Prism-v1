/**
 * The valuation service: reads the stored inputs, derives each approach's enterprise value with the engine,
 * enforces access with the shared rules, and returns the summary. Every call returns a `Result`.
 */
import {
  can, fail, ok, type ApproachPatch, type Principal, type Result, type ScenarioPatch, type ValuationSummaryDto,
} from '../../../core/build/index.js';
import type { Db } from '../db.js';
import { approachEv, type ApproachSpec } from '../engine/approachValue.js';
import { buildDcfInput, type DcfParams } from '../engine/dcfBuild.js';
import { summarise, type ApproachInput, type ScenarioInput } from '../engine/summary.js';
import { audit } from './audit.js';
import { company, periodsOf, subjectMetrics, targetOf } from './data.js';
import { financialRow } from './versions.js';

interface ValuationRow {
  id: string; company_id: string; measurement_date: string; name: string; status: string; currency: string;
  debt: number | null; cash: number | null;
}
interface ApproachRow extends DcfParams {
  id: string; type: string; name: string; calibrated: number; position: number;
  metric: string | null; selection: string | null; specified_multiple: number | null; entered_ev: number | null;
}
interface CompRow { approach_id: string; ev: number | null; revenue: number | null; ebitda: number | null; enabled: number }
interface ScenarioRow { id: string; method: string; probability: number | null }
interface WeightRow { scenario_id: string; approach_id: string; weight: number | null }

function loadSummary(db: Db, valuationId: string): ValuationSummaryDto | undefined {
  const v = db.prepare('SELECT * FROM valuations WHERE id = ?').get(valuationId) as ValuationRow | undefined;
  if (!v) return undefined;
  const approaches = db.prepare('SELECT * FROM approaches WHERE valuation_id = ? ORDER BY position').all(valuationId) as unknown as ApproachRow[];
  const scenarios = db.prepare('SELECT id, method, probability FROM scenarios WHERE valuation_id = ? ORDER BY position').all(valuationId) as unknown as ScenarioRow[];
  const weightRows = db.prepare(
    'SELECT w.scenario_id, w.approach_id, w.weight FROM scenario_weights w JOIN scenarios s ON s.id = w.scenario_id WHERE s.valuation_id = ?',
  ).all(valuationId) as unknown as WeightRow[];
  const comps = db.prepare(
    'SELECT c.approach_id, c.ev, c.revenue, c.ebitda, c.enabled FROM comps c JOIN approaches a ON a.id = c.approach_id WHERE a.valuation_id = ? ORDER BY c.position',
  ).all(valuationId) as unknown as CompRow[];
  const periods = periodsOf(db, v.company_id, financialRow(db, v.company_id, v.measurement_date)?.uid);
  const subject = subjectMetrics(periods);

  const inputs: ApproachInput[] = approaches.map((a) => {
    const spec: ApproachSpec = {
      type: a.type, metric: a.metric as ApproachSpec['metric'], selection: a.selection as ApproachSpec['selection'],
      specifiedMultiple: a.specified_multiple, enteredEv: a.entered_ev,
      comps: comps.filter((c) => c.approach_id === a.id).map((c) => ({ ev: c.ev, revenue: c.revenue, ebitda: c.ebitda, enabled: c.enabled === 1 })),
      dcf: a.type === 'dcf' ? buildDcfInput(periods, v.measurement_date, a) : undefined,
    };
    const weights: Record<string, number | null> = {};
    for (const w of weightRows) if (w.approach_id === a.id) weights[w.scenario_id] = w.weight;
    return { id: a.id, type: a.type, name: a.name, calibrated: a.calibrated === 1, enterpriseValue: approachEv(spec, subject), weights };
  });
  const scenarioInputs: ScenarioInput[] = scenarios.map((s) => ({ id: s.id, method: s.method, probability: s.probability }));
  const r = summarise({ debt: v.debt, cash: v.cash, approaches: inputs, scenarios: scenarioInputs });

  return {
    valuation: { id: v.id, companyId: v.company_id, name: v.name, status: v.status, currency: v.currency, measurementDate: v.measurement_date },
    approaches: inputs.map((a, i) => ({
      id: a.id, type: a.type, name: a.name, calibrated: a.calibrated,
      weights: scenarios.map((s) => ({ scenarioId: s.id, weight: weightRows.find((w) => w.approach_id === a.id && w.scenario_id === s.id)?.weight ?? null })),
      enterpriseValue: r.approaches[i]!.enterpriseValue, equity: r.approaches[i]!.equity,
    })),
    scenarios: scenarios.map((s, i) => ({ id: s.id, method: s.method, probability: s.probability, equity: r.scenarios[i]!.equity })),
    debt: r.debt, cash: r.cash,
    weightedEquity: r.weightedEquity, weightedEnterpriseValue: r.weightedEnterpriseValue,
    issues: r.issues,
  };
}

/** The headline valuation of a company: the most recent measurement's first valuation. */
export function valuationSummary(db: Db, p: Principal, companyId: string): Result<ValuationSummaryDto> {
  const c = company(db, p, companyId);
  if (!c.ok) return c;
  const row = db.prepare('SELECT id FROM valuations WHERE company_id = ? ORDER BY measurement_date DESC, id LIMIT 1').get(companyId) as { id: string } | undefined;
  if (!row) return fail('not-found', 'This company has no valuation yet.');
  return ok(loadSummary(db, row.id)!);
}

/** Resolve a valuation and check the principal may edit it. */
function editable(db: Db, p: Principal, valuationId: string): Result<ValuationRow> {
  const v = db.prepare('SELECT * FROM valuations WHERE id = ?').get(valuationId) as ValuationRow | undefined;
  if (!v) return fail('not-found', 'Valuation not found.');
  const c = company(db, p, v.company_id);
  if (!c.ok) return c;
  if (!can(p, 'edit', targetOf(c.data))) return fail('forbidden', 'You have view-only access to this valuation.');
  return ok(v);
}

const isFraction = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1;

/** Change an approach's weight (a fraction, or null to clear it) in every scenario or one, or its calibration flag. */
export function updateApproach(
  db: Db, p: Principal, valuationId: string, approachId: string, patch: ApproachPatch,
): Result<ValuationSummaryDto> {
  const v = editable(db, p, valuationId);
  if (!v.ok) return v;
  if (!db.prepare('SELECT id FROM approaches WHERE id = ? AND valuation_id = ?').get(approachId, valuationId)) return fail('not-found', 'Approach not found.');
  if (patch.scenarioId !== undefined && !db.prepare('SELECT id FROM scenarios WHERE id = ? AND valuation_id = ?').get(patch.scenarioId, valuationId)) {
    return fail('not-found', 'Scenario not found.');
  }

  const fields: Record<string, string[]> = {};
  if (patch.weight !== undefined && patch.weight !== null && !isFraction(patch.weight)) fields.weight = ['Weight must be a number from 0 to 1.'];
  if (patch.calibrated !== undefined && typeof patch.calibrated !== 'boolean') fields.calibrated = ['Calibrated must be true or false.'];
  if (Object.keys(fields).length) return fail('validation', 'The change is not valid.', fields);

  if (patch.weight !== undefined) {
    if (patch.scenarioId === undefined) {
      db.prepare('UPDATE scenario_weights SET weight = ? WHERE approach_id = ?').run(patch.weight, approachId);
    } else {
      db.prepare('UPDATE scenario_weights SET weight = ? WHERE approach_id = ? AND scenario_id = ?').run(patch.weight, approachId, patch.scenarioId);
    }
  }
  if (patch.calibrated !== undefined) db.prepare('UPDATE approaches SET calibrated = ? WHERE id = ?').run(patch.calibrated ? 1 : 0, approachId);
  audit(db, p, v.data.company_id, 'Edited', patch.calibrated !== undefined ? 'approach calibration' : 'approach weight');
  return ok(loadSummary(db, valuationId)!);
}

/** Change a scenario's probability (a fraction, or null to clear it). */
export function updateScenario(
  db: Db, p: Principal, valuationId: string, scenarioId: string, patch: ScenarioPatch,
): Result<ValuationSummaryDto> {
  const v = editable(db, p, valuationId);
  if (!v.ok) return v;
  if (!db.prepare('SELECT id FROM scenarios WHERE id = ? AND valuation_id = ?').get(scenarioId, valuationId)) return fail('not-found', 'Scenario not found.');
  if (patch.probability !== null && !isFraction(patch.probability)) {
    return fail('validation', 'The change is not valid.', { probability: ['Probability must be a number from 0 to 1.'] });
  }
  db.prepare('UPDATE scenarios SET probability = ? WHERE id = ?').run(patch.probability, scenarioId);
  audit(db, p, v.data.company_id, 'Edited', 'scenario probability');
  return ok(loadSummary(db, valuationId)!);
}
