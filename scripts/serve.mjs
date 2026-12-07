/** Minimal static server for the local demo. Not part of the published package. */
import { createServer, request as httpRequest } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
};

/** `/api/*` goes to the local backend (apps/backend, `npm run backend`), loopback only. */
const BACKEND_PORT = Number(process.env.BACKEND_PORT) || 4200;
function proxyToBackend(req, res) {
  const up = httpRequest({ host: '127.0.0.1', port: BACKEND_PORT, path: req.url, method: req.method, headers: req.headers }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers);
    r.pipe(res);
  });
  up.on('error', () => {
    res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ problem: { kind: 'unavailable', message: 'The backend is not reachable.', retryable: true } }));
  });
  req.pipe(up);
}

createServer(async (req, res) => {
  if ((req.url ?? '').startsWith('/api/')) return proxyToBackend(req, res);
  const url = new URL(req.url ?? '/', 'http://localhost');
  let path = decodeURIComponent(url.pathname);
  if (path === '/') path = '/examples/demo.html';
  const file = join(root, normalize(path).replace(/^(\.\.[/\\])+/, ''));
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'content-type': types[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  }
}).listen(Number(process.env.PORT) || 4178, function () { console.log(`serving on http://localhost:${this.address().port}`); });
