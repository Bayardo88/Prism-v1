/**
 * `npm run backend`: launcher for the local API (see start-server.ts).
 *
 * Checks the Node version before loading anything else: `node:sqlite` is imported
 * statically by the code below, and on an older Node that import would fail first,
 * with an obscure message.
 */
if (Number(process.versions.node.split('.')[0]) < 24) {
  console.error(`The backend needs Node 24 or newer (this is ${process.versions.node}). It uses the built-in node:sqlite.`);
  process.exit(1);
}
await import('./start-server.js');

export {};
