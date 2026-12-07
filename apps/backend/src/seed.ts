/**
 * Seeding. Deterministic: the same rows every time, with a fixed as-of date and stable ids (company
 * slugs). Each of the 200 companies gets financial statements, a cap table with fund ownership, documents,
 * an audit trail and, where the record says so, daily NAV; each active company gets a valuation
 * (seed/generate.ts). Cohesity and ABC Co are curated (seed/curated.ts). Each company's latest measurement
 * has two financial versions and two cap table versions (seed/versions.ts).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate, type Db } from './db.js';
import { curate } from './seed/curated.js';
import { versionRows } from './seed/versions.js';
import { generateCompany, type CompanyRecord, type Context, type UserRow } from './seed/generate.js';

/** The demo firm's stable id (matches `firm.id` in the product's fixtures). */
export const DEMO_FIRM_ID = 'spatical';

/** The date the placeholder data is "as of". Fixed so snapshots are stable. */
export const AS_OF_DATE = '2026-06-30';

const here = dirname(fileURLToPath(import.meta.url));
const COMPANIES_JSON = join(here, '..', '..', 'product', 'db', 'companies.json');

interface SeedFile {
  /** The firm's display name. The id is the demo firm's stable id. */
  firm: string;
  funds: Array<{ id: string; name: string; vintage: number }>;
  companies: CompanyRecord[];
}

const USERS: Array<UserRow & { email: string; grant: { scope: 'firm' | 'fund'; level: string } }> = [
  { id: 'u-bayardo', name: 'Bayardo V', email: 'bayardo@spatical.com', role: 'firm-admin', grant: { scope: 'firm', level: 'admin' } },
  { id: 'u-morgan', name: 'Morgan Lee', email: 'morgan@spatical.com', role: 'fund-admin', grant: { scope: 'firm', level: 'edit' } },
  { id: 'u-avery', name: 'Avery Chen', email: 'avery@spatical.com', role: 'analyst', grant: { scope: 'firm', level: 'edit' } },
  { id: 'u-sam', name: 'Sam Okafor', email: 'sam@spatical.com', role: 'analyst', grant: { scope: 'firm', level: 'edit' } },
  { id: 'u-riley', name: 'Riley Novak', email: 'riley@auditco.com', role: 'auditor', grant: { scope: 'firm', level: 'view' } },
  { id: 'u-jordan', name: 'Jordan Park', email: 'jordan@spatical.com', role: 'full-access-viewer', grant: { scope: 'firm', level: 'view' } },
  { id: 'u-casey', name: 'Casey Ruiz', email: 'casey@spatical.com', role: 'export-viewer', grant: { scope: 'firm', level: 'view' } },
  { id: 'u-taylor', name: 'Taylor Brooks', email: 'taylor@spatical.com', role: 'limited-viewer', grant: { scope: 'fund', level: 'view' } },
];

type Row = Record<string, string | number | null>;
function insert(db: Db, table: string, rows: readonly Row[]): void {
  if (rows.length === 0) return;
  // Rows of one table can carry different optional fields (a common stock has no strike); use every column any row has.
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const stmt = db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`);
  for (const r of rows) stmt.run(...cols.map((c) => r[c] ?? null));
}

export function seed(db: Db, source: SeedFile = JSON.parse(readFileSync(COMPANIES_JSON, 'utf8')) as SeedFile): void {
  migrate(db);
  const ctx: Context = { fundIds: source.funds.map((f) => f.id), users: USERS };
  db.exec('BEGIN');
  try {
    db.prepare('INSERT INTO firms (id, name) VALUES (?, ?)').run(DEMO_FIRM_ID, source.firm);
    insert(db, 'funds', source.funds.map((f) => ({ id: f.id, firm_id: DEMO_FIRM_ID, name: f.name, vintage: f.vintage })));
    insert(db, 'users', USERS.map((u) => ({ id: u.id, firm_id: DEMO_FIRM_ID, name: u.name, email: u.email, role: u.role })));
    insert(db, 'grants', USERS.map((u) => ({
      user_id: u.id, scope_type: u.grant.scope, scope_id: u.grant.scope === 'firm' ? DEMO_FIRM_ID : (source.funds[0]?.id ?? DEMO_FIRM_ID), level: u.grant.level,
    })));

    for (const rec of source.companies) {
      const data = curate(rec.id, generateCompany(rec, ctx));
      insert(db, 'companies', [{
        id: rec.id, firm_id: DEMO_FIRM_ID, fund_id: rec.fundId, name: rec.name, currency: 'USD', as_of: rec.asOf,
        fiscal_year_end_month: data.fiscalYearEnd.month, fiscal_year_end_day: data.fiscalYearEnd.day,
        valuation_status: rec.valuationStatus, record: JSON.stringify(rec),
      }]);
      const v = versionRows(rec.id, rec.asOf, data);
      insert(db, 'measurements', [v.measurement]);
      insert(db, 'financial_versions', v.financialVersions);
      insert(db, 'cap_table_versions', v.capTableVersions);
      insert(db, 'financial_periods', v.periods);
      insert(db, 'securities', v.securities);
      insert(db, 'fund_ownership', v.fundOwnership);
      if (data.valuation) {
        insert(db, 'valuations', [data.valuation.row]);
        insert(db, 'approaches', data.valuation.approaches);
        insert(db, 'comps', data.valuation.comps);
        insert(db, 'scenarios', data.valuation.scenarios);
        insert(db, 'scenario_weights', data.valuation.weights);
      }
      insert(db, 'documents', data.documents);
      insert(db, 'audit_log', data.audit);
      insert(db, 'daily_nav', data.nav);
    }

    // Comparable groups: one per sector, the first twelve companies A to Z.
    const bySector = new Map<string, string[]>();
    for (const c of [...source.companies].sort((a, b) => a.name.localeCompare(b.name))) {
      const list = bySector.get(c.sector) ?? [];
      if (list.length < 12) list.push(c.id);
      bySector.set(c.sector, list);
    }
    const groups = [...bySector.entries()].map(([sector, ids]) => ({ id: `group-${sector.toLowerCase().replace(/[^a-z]+/g, '-')}`, name: `${sector} peers`, ids }));
    insert(db, 'comp_groups', groups.map((g) => ({ id: g.id, name: g.name })));
    insert(db, 'comp_group_members', groups.flatMap((g) => g.ids.map((company_id) => ({ group_id: g.id, company_id }))));
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
