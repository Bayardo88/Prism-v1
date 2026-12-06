/** Shared readers for the stored inputs. Rows are database-shaped (snake_case); nothing here calculates. */
import { can, fail, ok, type Principal, type Result, type Target } from '../../../core/build/index.js';
import type { Db } from '../db.js';
import type { PeriodRow } from '../engine/dcfBuild.js';
import { ebitdaOf } from '../engine/dcfBuild.js';
import type { SubjectMetrics } from '../engine/approachValue.js';

export interface CompanyRow {
  id: string; firm_id: string; fund_id: string; name: string; currency: string; as_of: string;
  fiscal_year_end_month: number; fiscal_year_end_day: number; valuation_status: string; record: string;
}

export const targetOf = (c: Pick<CompanyRow, 'id' | 'firm_id' | 'fund_id'>): Target => ({ firmId: c.firm_id, fundId: c.fund_id, companyId: c.id });

/** The principal may see this company, or it reads as absent (P8). */
export function company(db: Db, p: Principal, id: string): Result<CompanyRow> {
  const c = db.prepare('SELECT * FROM companies WHERE id = ?').get(id) as CompanyRow | undefined;
  if (!c || !can(p, 'view', targetOf(c))) return fail('not-found', 'Company not found.');
  return ok(c);
}

/** The periods of a financial version. Without one, the first version of the latest measurement (Primary). */
export function periodsOf(db: Db, companyId: string, financialUid?: string): PeriodRow[] {
  const uid = financialUid ?? (db.prepare(
    'SELECT uid FROM financial_versions WHERE company_id = ? ORDER BY measurement_date DESC, rowid LIMIT 1',
  ).get(companyId) as { uid: string } | undefined)?.uid;
  if (!uid) return [];
  return db.prepare('SELECT * FROM financial_periods WHERE financial_version_uid = ? ORDER BY period_end, kind').all(uid) as unknown as PeriodRow[];
}

/** The subject company's metrics for comparable approaches: LTM and NTM revenue and EBITDA. */
export function subjectMetrics(periods: readonly PeriodRow[]): SubjectMetrics {
  const ltm = periods.find((p) => p.kind === 'LTM');
  const ntm = periods.find((p) => p.kind === 'NTM');
  return { ltmRevenue: ltm?.revenue ?? null, ntmRevenue: ntm?.revenue ?? null, ltmEbitda: ltm ? ebitdaOf(ltm) : null, ntmEbitda: ntm ? ebitdaOf(ntm) : null };
}
