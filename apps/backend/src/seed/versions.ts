/**
 * The versions of a company's latest measurement, built from the data the generator made (the Primary versions).
 *
 *   Financials   Primary Financial Statement, and a Downside Case: every FORECAST income-statement line at 80%
 *                (actuals never differ by scenario)
 *   Cap tables   Primary Captable, and a Secondary Captable: the same securities and positions plus an option pool of
 *                10% of the base shares (added to "Unissued Options", or created)
 *
 * Each cap table version and its paired Fund Ownership share one uid. Keys are the product's, so a page's context ids
 * (fin-primary, ct-secondary, ...) are the backend's.
 */
import { uidOf } from '../uid.js';
import type { CompanyData } from './generate.js';

type Row = Record<string, string | number | null>;


export const FINANCIAL_VERSIONS = [
  { key: 'fin-primary', name: 'Primary Financial Statement', scenario: 'base' },
  { key: 'fin-downside', name: 'Downside Case', scenario: 'downside' },
] as const;
export const CAP_TABLE_VERSIONS = [
  { key: 'ct-primary', name: 'Primary Captable', scenario: 'base', ownership_key: 'own-primary', ownership_name: 'Primary Fund Ownership' },
  { key: 'ct-secondary', name: 'Secondary Captable', scenario: 'option-pool', ownership_key: 'own-secondary', ownership_name: 'Secondary Fund Ownership' },
] as const;

export const DOWNSIDE_FACTOR = 0.8;
export const POOL_FRACTION = 0.1;
const INCOME_LINES = ['revenue', 'cost_of_sales', 'operating_expenses', 'depreciation', 'amortization', 'interest', 'other_expense', 'taxes'] as const;
const cents = (n: number) => Math.round(n * 100) / 100;

export interface VersionedRows {
  measurement: Row;
  financialVersions: Row[];
  capTableVersions: Row[];
  periods: Row[];
  securities: Row[];
  fundOwnership: Row[];
}

export function versionRows(companyId: string, measurement: string, data: CompanyData): VersionedRows {
  const fin = (key: string) => uidOf(companyId, measurement, key);

  const financialVersions = FINANCIAL_VERSIONS.map((v) => ({ uid: fin(v.key), company_id: companyId, measurement_date: measurement, key: v.key, name: v.name, scenario: v.scenario }));
  const capTableVersions = CAP_TABLE_VERSIONS.map((v) => ({ uid: fin(v.key), company_id: companyId, measurement_date: measurement, ...v, revision: 1 }));

  const primaryFin = fin('fin-primary');
  const downsideFin = fin('fin-downside');
  const periods: Row[] = data.periods.map((p) => ({ ...p, financial_version_uid: primaryFin }));
  for (const p of data.periods) {
    const down: Row = { ...p, id: `${p.id}@fin-downside`, financial_version_uid: downsideFin };
    if (p.is_projection === 1) for (const k of INCOME_LINES) down[k] = cents((p[k] as number) * DOWNSIDE_FACTOR);
    periods.push(down);
  }

  const primaryCt = fin('ct-primary');
  const secondaryCt = fin('ct-secondary');
  const securities: Row[] = data.securities.map((s) => ({ ...s, cap_table_version_uid: primaryCt }));
  const fundOwnership: Row[] = data.fundOwnership.map((o) => ({ ...o, cap_table_version_uid: primaryCt }));

  const base = data.securities.reduce((t, s) => t + ((s.shares as number) ?? 0), 0);
  const pool = Math.round(base * POOL_FRACTION);
  const second: Row[] = data.securities.map((s) => ({ ...s, id: `${s.id}@ct-secondary`, cap_table_version_uid: secondaryCt }));
  const existing = second.find((s) => s.type === 'unissued-options');
  if (existing) existing.shares = (existing.shares as number) + pool;
  else {
    second.push({
      id: `${companyId}-sec-pool@ct-secondary`, company_id: companyId, cap_table_version_uid: secondaryCt, name: 'Unissued Options', type: 'unissued-options',
      shares: pool, conversion_rate: 1, liquidation_multiple: 1, participating: 0, dividend_pik: 0,
      position: Math.max(...data.securities.map((s) => s.position as number)) + 1,
    });
  }
  securities.push(...second);
  for (const o of data.fundOwnership) fundOwnership.push({ ...o, security_id: `${o.security_id}@ct-secondary`, cap_table_version_uid: secondaryCt });

  return { measurement: { company_id: companyId, date: measurement, market_date: measurement }, financialVersions, capTableVersions, periods, securities, fundOwnership };
}
