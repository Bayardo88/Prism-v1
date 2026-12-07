/**
 * `npm run backend`: the local API on http://127.0.0.1:4200. Loopback only, and
 * `x-principal` is a local role switch, not authentication (api/handler.ts).
 */
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { DEFAULT_DB_PATH, openFile, schemaVersion } from './db.js';
import { SCHEMA_VERSION } from './schema.js';
import { seed } from './seed.js';
import { handle } from './api/handler.js';



const PORT = Number(process.env.PORT ?? 4200);
const HOST = '127.0.0.1';
const path = process.env.SCALAR_DB ?? DEFAULT_DB_PATH;

const db = openFile(path);
const fresh = !existsSync(path) || schemaVersion(db) === 0;
if (fresh) {
  seed(db);
  console.log(`seeded ${path}`);
} else if (schemaVersion(db) !== SCHEMA_VERSION) {
  console.error(`${path} is schema v${schemaVersion(db)}, this build expects v${SCHEMA_VERSION}. Run: npm run backend:reset`);
  process.exit(1);
}

const readBody = (req: import('node:http').IncomingMessage) =>
  new Promise<unknown>((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : undefined); } catch { resolve(undefined); } });
  });

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${HOST}`);
  const body = req.method === 'GET' ? undefined : await readBody(req);
  const headers: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(req.headers)) headers[k] = Array.isArray(v) ? v[0] : v;
  try {
    const out = handle(db, { method: req.method ?? 'GET', path: url.pathname, query: Object.fromEntries(url.searchParams), headers, body });
    res.writeHead(out.status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(out.body));
  } catch (e) {
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ problem: { kind: 'server', message: (e as Error).message, retryable: true } }));
  }
}).listen(PORT, HOST, () => console.log(`scalar-backend on http://${HOST}:${PORT}`));
