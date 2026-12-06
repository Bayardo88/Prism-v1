/**
 * `npm run backend:snapshot`: write the engine's responses as static JSON so the product
 * can render the same screens where no API can run (the Netlify demo, read only).
 *
 *   apps/product/snapshot/manifest.json
 *   apps/product/snapshot/companies/<id>/valuation-summary.json
 *
 * Built from a fresh in-memory database, never from a developer's edited file, so the
 * snapshot is reproducible. Every file is the exact body the API returns for the demo
 * analyst. Only companies that have a valuation are written; the rest read as "not found",
 * as they do from the API.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openMemory } from './db.js';
import { SCHEMA_VERSION } from './schema.js';
import { AS_OF_DATE, seed } from './seed.js';
import { ENGINE_VERSION, handle } from './api/handler.js';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, '..', '..', 'product', 'snapshot');
const SNAPSHOT_VERSION = 1;

const db = openMemory();
seed(db);
rmSync(OUT, { recursive: true, force: true });

const ids = (db.prepare('SELECT DISTINCT company_id AS id FROM valuations ORDER BY company_id').all() as unknown as Array<{ id: string }>).map((r) => r.id);
for (const id of ids) {
  const r = handle(db, { method: 'GET', path: `/api/companies/${id}/valuation-summary`, headers: { 'x-principal': 'analyst' } });
  if (r.status !== 200) throw new Error(`snapshot of ${id} answered ${r.status}`);
  const dir = join(OUT, 'companies', id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'valuation-summary.json'), `${JSON.stringify(r.body, null, 2)}\n`);
}
mkdirSync(OUT, { recursive: true });
writeFileSync(
  join(OUT, 'manifest.json'),
  `${JSON.stringify({ snapshotVersion: SNAPSHOT_VERSION, engineVersion: ENGINE_VERSION, schemaVersion: SCHEMA_VERSION, asOf: AS_OF_DATE, companies: ids }, null, 2)}\n`,
);
console.log(`snapshot: ${ids.length} company valuation(s) → ${OUT}`);
