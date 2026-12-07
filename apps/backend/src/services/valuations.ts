/**
 * The valuation service: reads inputs from the database, enforces access with the
 * shared rules, and returns the engine's figures. Every call returns a `Result`.
 */
import {
  can, fail, ok, type ApproachPatch, type Principal, type Result, type ScenarioPatch, type Target, type ValuationSummaryDto,
} from '../../../core/build/index.js';
import type { Db } from '../db.js';
import { summarise, type ApproachInput, type ScenarioInput } from '../engine/summary.js';

interface CompanyRow { id: string; firm_id: string; fund_id: string }
interface ValuationRow {
  id: string; company_id: string; measurement_date: string; name: string; status: string; currency: string;
  debt: number | null; cash: number | null;
}
interface ApproachRow { id: string; type: string; name: string; weight: number | null; calibrated: number; enterprise_value: number | null }
interface ScenarioRow { id: string; method: string; probability: number | null }

const targetOf = (c: CompanyRow): Target => ({ firmId: c.firm_id, fundId: c.fund_id, companyId: c.id });

/** The principal may see this company, or it reads as absent (P8). */
function company(db: Db, p: Principal, id: string): Result<CompanyRow> {
  const c = db.prepare('SELECT id, firm_id, fund_id FROM companies WHERE id = ?').get(id) as CompanyRow | undefined;
  if (!c || !can(p, 'view', targetOf(c))) return fail('not-found', 'Company not found.');
  return ok(c);
}

function loadSummary(db: Db, valuationId: string): ValuationSummaryDto | undefined {
  const v = db.prepare('SELECT * FROM valuations WHERE id = ?').get(valuationId) as ValuationRow | undefined;
  if (!v) return undefined;
  const approaches = db
    .prepare('SELECT id, type, name, weight, calibrated, enterprise_value FROM approaches WHERE valuation_id = ? ORDER BY position')
    .all(valuationId) as unknown as ApproachRow[];
  const scenarios = db
    .prepare('SELECT id, method, probability FROM scenarios WHERE valuation_id = ? ORDER BY position')
    .all(valuationId) as unknown as ScenarioRow[];

  const inputApproaches: ApproachInput[] = approaches.map((a) => ({
    id: a.id, type: a.type, name: a.name, weight: a.weight, calibrated: a.calibrated === 1, enterpriseValue: a.enterprise_value,
  }));
  const inputScenarios: ScenarioInput[] = scenarios.map((s) => ({ id: s.id, method: s.method, probability: s.probability }));
  const r = summarise({ debt: v.debt, cash: v.cash, approaches: inputApproaches, scenarios: inputScenarios });

  return {
    valuation: { id: v.id, companyId: v.company_id, name: v.name, status: v.status, currency: v.currency, measurementDate: v.measurement_date },
    approaches: inputApproaches.map((a, i) => ({
      id: a.id, type: a.type, name: a.name, calibrated: a.calibrated, weight: a.weight,
      enterpriseValue: r.approaches[i]!.enterpriseValue, equity: r.approaches[i]!.equity,
    })),
    scenarios: inputScenarios.map((s, i) => ({ id: s.id, method: s.method, probability: s.probability, equity: r.scenarios[i]!.equity })),
    debt: r.debt, cash: r.cash,
    weightedEquity: r.weightedEquity, weightedEnterpriseValue: r.weightedEnterpriseValue,
    issues: r.issues,
  };
}

/** The headline valuation of a company: the most recent measurement's first valuation. */
export function valuationSummary(db: Db, p: Principal, companyId: string): Result<ValuationSummaryDto> {
  const c = company(db, p, companyId);
  if (!c.ok) return c;
  const row = db
    .prepare('SELECT id FROM valuations WHERE company_id = ? ORDER BY measurement_date DESC, id LIMIT 1')
    .get(companyId) as { id: string } | undefined;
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

/** Change an approach's weight (a fraction, or null to clear it) or its calibration flag. */
export function updateApproach(
  db: Db, p: Principal, valuationId: string, approachId: string, patch: ApproachPatch,
): Result<ValuationSummaryDto> {
  const v = editable(db, p, valuationId);
  if (!v.ok) return v;
  const a = db.prepare('SELECT id FROM approaches WHERE id = ? AND valuation_id = ?').get(approachId, valuationId);
  if (!a) return fail('not-found', 'Approach not found.');

  const fields: Record<string, string[]> = {};
  if (patch.weight !== undefined && patch.weight !== null && !isFraction(patch.weight)) fields.weight = ['Weight must be a number from 0 to 1.'];
  if (patch.calibrated !== undefined && typeof patch.calibrated !== 'boolean') fields.calibrated = ['Calibrated must be true or false.'];
  if (Object.keys(fields).length) return fail('validation', 'The change is not valid.', fields);

  if (patch.weight !== undefined) db.prepare('UPDATE approaches SET weight = ? WHERE id = ?').run(patch.weight, approachId);
  if (patch.calibrated !== undefined) db.prepare('UPDATE approaches SET calibrated = ? WHERE id = ?').run(patch.calibrated ? 1 : 0, approachId);
  return ok(loadSummary(db, valuationId)!);
}

/** Change a scenario's probability (a fraction, or null to clear it). */
export function updateScenario(
  db: Db, p: Principal, valuationId: string, scenarioId: string, patch: ScenarioPatch,
): Result<ValuationSummaryDto> {
  const v = editable(db, p, valuationId);
  if (!v.ok) return v;
  const s = db.prepare('SELECT id FROM scenarios WHERE id = ? AND valuation_id = ?').get(scenarioId, valuationId);
  if (!s) return fail('not-found', 'Scenario not found.');
  if (patch.probability !== null && !isFraction(patch.probability)) {
    return fail('validation', 'The change is not valid.', { probability: ['Probability must be a number from 0 to 1.'] });
  }
  db.prepare('UPDATE scenarios SET probability = ? WHERE id = ?').run(patch.probability, scenarioId);
  return ok(loadSummary(db, valuationId)!);
}
