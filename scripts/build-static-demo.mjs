/**
 * `npm run demo:static`: assemble `static-demo/`, the folder the Netlify demo deploys.
 * The product in `static` mode (read only), the backend-generated snapshot, the design
 * system build and the shared rules build. No server is needed to open it.
 */
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = new URL('..', import.meta.url).pathname;
const run = (args) => { if (spawnSync('npm', args, { cwd: root, stdio: 'inherit' }).status !== 0) process.exit(1); };
run(['run', 'build']); run(['run', 'build:product']); run(['run', 'backend:snapshot']);

const out = join(root, 'static-demo');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'apps'), { recursive: true });
cpSync(join(root, 'dist'), join(out, 'dist'), { recursive: true, filter: (s) => !s.includes('/dist/test') });
cpSync(join(root, 'apps/core/build'), join(out, 'apps/core/build'), { recursive: true });
cpSync(join(root, 'apps/product'), join(out, 'apps/product'), {
  recursive: true,
  filter: (s) => !/\/apps\/product\/(src|db|tsconfig\.json)/.test(s),
});
writeFileSync(join(out, 'apps/product/product-config.json'), '{ "mode": "static" }\n');
writeFileSync(join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=apps/product/index.html"><title>Scalar</title>');
console.log(`static demo → ${out}`);
