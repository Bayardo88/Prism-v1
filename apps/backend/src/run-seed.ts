/** `npm run backend:seed` / `backend:reset`: build the database file. */
import { rmSync } from 'node:fs';
import { DEFAULT_DB_PATH, openFile } from './db.js';
import { seed } from './seed.js';



const path = process.env.SCALAR_DB ?? DEFAULT_DB_PATH;
if (process.argv.includes('--reset')) rmSync(path, { force: true });
const db = openFile(path);
try {
  seed(db);
  console.log(`seeded ${path}`);
} catch (e) {
  console.error(`could not seed ${path}: ${(e as Error).message}. Run with --reset to rebuild it.`);
  process.exit(1);
}
