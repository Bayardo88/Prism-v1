/**
 * `npm run backend:seed` / `backend:reset`: launcher (see run-seed.ts).
 *
 * Checks the Node version before loading anything else: `node:sqlite` is imported
 * statically by the code below, and on an older Node that import would fail first,
 * with an obscure message.
 */
if (Number(process.versions.node.split('.')[0]) < 24) {
  console.error(`The backend needs Node 24 or newer (this is ${process.versions.node}). It uses the built-in node:sqlite.`);
  process.exit(1);
}
await import('./run-seed.js');

export {};
