/**
 * `npm run dev:full`: build, then start the backend (API on 127.0.0.1:4200) and the
 * static server (UI on :4178, `/api` proxied). The backend seeds itself only when its
 * database is missing; `npm run backend:reset` rebuilds it. Ctrl-C stops both.
 */
import { spawn, spawnSync } from 'node:child_process';

const run = (cmd, args) => spawnSync(cmd, args, { stdio: 'inherit' });
if (run('npm', ['run', 'build']).status !== 0 || run('npm', ['run', 'build:product']).status !== 0 || run('npm', ['run', 'build:backend']).status !== 0) {
  process.exit(1);
}

const children = [
  spawn('node', ['apps/backend/build/server.js'], { stdio: 'inherit' }),
  spawn('node', ['scripts/serve.mjs'], { stdio: 'inherit' }),
];
const stop = () => { for (const c of children) c.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
for (const c of children) c.on('exit', (code) => { if (code) stop(); });
