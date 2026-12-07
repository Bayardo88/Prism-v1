/**
 * Versions: which measurement, financial version and cap table version a read is about. A read names them in the
 * query (`?measurement=&financial=&capTable=`); the defaults are the latest measurement and each kind's first version.
 * An unknown one is `not-found`. The cap table version and its paired Fund Ownership are one record.
 */
import {
  fail, ok, type CapTableVersionDto, type Principal, type Result, type VersionRefDto, type VersionsDto,
} from '../../../core/build/index.js';
import type { Db } from '../db.js';
import { company } from './data.js';

export interface VersionQuery { measurement?: string; financial?: string; capTable?: string }

export interface FinRow { uid: string; company_id: string; measurement_date: string; key: string; name: string; scenario: string }
export interface CtRow extends FinRow { ownership_key: string; ownership_name: string; revision: number }

export interface Context { measurement: string; financial: FinRow; capTable: CtRow }

export const refOf = (r: FinRow): VersionRefDto => ({ key: r.key, name: r.name, scenario: r.scenario });
export const capTableRefOf = (r: CtRow): CapTableVersionDto => ({ ...refOf(r), ownership: { key: r.ownership_key, name: r.ownership_name }, revision: r.revision });

/** The latest measurement date a company has. */
export const latestMeasurement = (db: Db, companyId: string): string | undefined =>
  (db.prepare('SELECT date FROM measurements WHERE company_id = ? ORDER BY date DESC LIMIT 1').get(companyId) as { date: string } | undefined)?.date;

export const financialRow = (db: Db, companyId: string, measurement: string, key?: string): FinRow | undefined =>
  (key === undefined
    ? db.prepare('SELECT * FROM financial_versions WHERE company_id = ? AND measurement_date = ? ORDER BY rowid LIMIT 1').get(companyId, measurement)
    : db.prepare('SELECT * FROM financial_versions WHERE company_id = ? AND measurement_date = ? AND key = ?').get(companyId, measurement, key)) as FinRow | undefined;

export const capTableRow = (db: Db, companyId: string, measurement: string, key?: string): CtRow | undefined =>
  (key === undefined
    ? db.prepare('SELECT * FROM cap_table_versions WHERE company_id = ? AND measurement_date = ? ORDER BY rowid LIMIT 1').get(companyId, measurement)
    : db.prepare('SELECT * FROM cap_table_versions WHERE company_id = ? AND measurement_date = ? AND key = ?').get(companyId, measurement, key)) as CtRow | undefined;

/** Resolve the context a read is about, or say which part is unknown. */
export function resolveContext(db: Db, companyId: string, q: VersionQuery = {}): Result<Context> {
  const measurement = q.measurement ?? latestMeasurement(db, companyId);
  if (!measurement || !db.prepare('SELECT 1 FROM measurements WHERE company_id = ? AND date = ?').get(companyId, measurement)) {
    return fail('not-found', 'That measurement does not exist for this company.');
  }
  const financial = financialRow(db, companyId, measurement, q.financial);
  if (!financial) return fail('not-found', 'That financial version does not exist.');
  const capTable = capTableRow(db, companyId, measurement, q.capTable);
  if (!capTable) return fail('not-found', 'That cap table version does not exist.');
  return ok({ measurement, financial, capTable });
}

export function listVersions(db: Db, p: Principal, companyId: string, measurement?: string): Result<VersionsDto> {
  const c = company(db, p, companyId);
  if (!c.ok) return c;
  const m = measurement ?? latestMeasurement(db, companyId);
  if (!m || !db.prepare('SELECT 1 FROM measurements WHERE company_id = ? AND date = ?').get(companyId, m)) return fail('not-found', 'That measurement does not exist for this company.');
  const measurements = db.prepare('SELECT date, market_date FROM measurements WHERE company_id = ? ORDER BY date DESC').all(companyId) as unknown as Array<{ date: string; market_date: string }>;
  const fins = db.prepare('SELECT * FROM financial_versions WHERE company_id = ? AND measurement_date = ? ORDER BY rowid').all(companyId, m) as unknown as FinRow[];
  const cts = db.prepare('SELECT * FROM cap_table_versions WHERE company_id = ? AND measurement_date = ? ORDER BY rowid').all(companyId, m) as unknown as CtRow[];
  const vals = db.prepare('SELECT id, name, status FROM valuations WHERE company_id = ? AND measurement_date = ? ORDER BY rowid').all(companyId, m) as unknown as Array<{ id: string; name: string; status: string }>;
  return ok({
    measurements: measurements.map((x) => ({ date: x.date, marketDate: x.market_date })),
    measurement: m, financials: fins.map(refOf), capTables: cts.map(capTableRefOf), valuations: vals,
  });
}
