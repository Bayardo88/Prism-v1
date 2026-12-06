/**
 * `npm run backend:snapshot`: write the engine's responses as static JSON so the product
 * can render the same screens where no API can run (the Netlify demo, read only).
 *
 *   apps/product/snapshot/manifest.json
 *   apps/product/snapshot/companies/<id>/{valuation-summary,versions,financials,cap-table,waterfall,documents,audit-log,daily-nav}.json
 *   apps/product/snapshot/companies/<id>/{financials,cap-table,waterfall}.<version key>.json   (versions after the first)
 *   apps/product/snapshot/firm/{audit-log,users,comp-groups}.json
 *
 * Built from a fresh in-memory database, never from a developer's edited file, so the
 * snapshot is reproducible. Every file is the exact body the API returns for the demo
 * analyst. A response the API answers 404 to is not written, so it reads as "not found" here too.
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

const ask = (path: string, principal = 'analyst', query?: Record<string, string>) => handle(db, { method: 'GET', path, query, headers: { 'x-principal': principal } });
const write = (file: string, body: unknown) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(body)}\n`);
};

// Per company: every response the product reads. A 404 (no valuation, no daily NAV) writes no file, so the
// static repository answers "not found", as the API does.
const PER_COMPANY = ['valuation-summary', 'versions', 'financials', 'cap-table', 'waterfall', 'documents', 'audit-log', 'daily-nav'];
// Reads that depend on a version: the first version is the plain file, the others `<name>.<key>.json`.
const BY_VERSION: Record<string, 'financial' | 'capTable'> = { financials: 'financial', 'cap-table': 'capTable', waterfall: 'capTable' };
const companyIds = (db.prepare('SELECT id FROM companies ORDER BY id').all() as unknown as Array<{ id: string }>).map((r) => r.id);
const ids: string[] = [];
let files = 0;
for (const id of companyIds) {
  for (const name of PER_COMPANY) {
    const r = ask(`/api/companies/${id}/${name}`);
    if (r.status === 404) continue;
    if (r.status !== 200) throw new Error(`snapshot of ${id}/${name} answered ${r.status}`);
    write(join(OUT, 'companies', id, `${name}.json`), r.body);
    files++;
    if (name === 'valuation-summary') ids.push(id);
  }
  const versions = ask(`/api/companies/${id}/versions`).body as { financials: Array<{ key: string }>; capTables: Array<{ key: string }> };
  for (const [name, kind] of Object.entries(BY_VERSION)) {
    for (const v of (kind === 'financial' ? versions.financials : versions.capTables).slice(1)) {
      const r = ask(`/api/companies/${id}/${name}`, 'analyst', { [kind]: v.key });
      if (r.status !== 200) throw new Error(`snapshot of ${id}/${name} for ${v.key} answered ${r.status}`);
      write(join(OUT, 'companies', id, `${name}.${v.key}.json`), r.body);
      files++;
    }
  }
}
// Firm level, as the roles that may see them.
for (const [name, path, principal] of [['audit-log', '/api/audit-log', 'analyst'], ['users', '/api/users', 'firm-admin'], ['comp-groups', '/api/comp-groups', 'analyst']] as const) {
  const r = ask(path, principal);
  if (r.status !== 200) throw new Error(`snapshot of ${name} answered ${r.status}`);
  write(join(OUT, 'firm', `${name}.json`), r.body);
  files++;
}
mkdirSync(OUT, { recursive: true });
writeFileSync(
  join(OUT, 'manifest.json'),
  `${JSON.stringify({ snapshotVersion: SNAPSHOT_VERSION, engineVersion: ENGINE_VERSION, schemaVersion: SCHEMA_VERSION, asOf: AS_OF_DATE, companies: ids }, null, 2)}\n`,
);
console.log(`snapshot: ${files} files, ${ids.length} valuations → ${OUT}`);
