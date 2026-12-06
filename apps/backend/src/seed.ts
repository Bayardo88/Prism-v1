/**
 * Seeding. Deterministic: the same rows every time, with a fixed as-of date and
 * stable ids (company slugs). M1 seeds the 200 companies and funds from the
 * product's seed file and one fully built valuation (Cohesity). Later milestones
 * add the rest of the placeholder data (docs/backend/seam-inventory.md).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate, type Db } from './db.js';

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
  companies: Array<{ id: string; fundId: string; name: string; asOf: string; valuationStatus: string }>;
}

export function seed(db: Db, source: SeedFile = JSON.parse(readFileSync(COMPANIES_JSON, 'utf8')) as SeedFile): void {
  migrate(db);
  db.exec('BEGIN');
  try {
    const firm = { id: DEMO_FIRM_ID, name: source.firm };
    db.prepare('INSERT INTO firms (id, name) VALUES (?, ?)').run(firm.id, firm.name);
    const fund = db.prepare('INSERT INTO funds (id, firm_id, name, vintage) VALUES (?, ?, ?, ?)');
    for (const f of source.funds) fund.run(f.id, firm.id, f.name, f.vintage);
    const company = db.prepare(
      'INSERT INTO companies (id, firm_id, fund_id, name, currency, as_of, valuation_status, record) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    );
    for (const c of source.companies) {
      company.run(c.id, firm.id, c.fundId, c.name, 'USD', c.asOf, c.valuationStatus, JSON.stringify(c));
    }
    seedCohesityValuation(db);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/**
 * Cohesity's valuation, chosen so the weighted equity equals the company record's
 * equity value (docs/backend/seam-inventory.md §3, hand-worked).
 */
function seedCohesityValuation(db: Db): void {
  const exists = db.prepare('SELECT 1 FROM companies WHERE id = ?').get('cohesity');
  if (!exists) return;
  db.prepare(
    'INSERT INTO valuations (id, company_id, measurement_date, name, status, currency, debt, cash) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run('cohesity-val-1', 'cohesity', '2026-03-31', 'Valuation 1', 'draft', 'USD', 20_000_000, 8_000_000);
  const approach = db.prepare(
    'INSERT INTO approaches (id, valuation_id, type, name, weight, calibrated, enterprise_value, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  approach.run('cohesity-gpc', 'cohesity-val-1', 'gpc', 'Guideline Public Companies', 0.6, 0, 168_000_000, 0);
  approach.run('cohesity-ma', 'cohesity-val-1', 'ma-comps', 'M&A Comps', 0.4, 0, 160_750_000, 1);
  db.prepare('INSERT INTO scenarios (id, valuation_id, method, probability, position) VALUES (?, ?, ?, ?, ?)').run(
    'cohesity-scn-1', 'cohesity-val-1', 'Waterfall', 1, 0,
  );
}
