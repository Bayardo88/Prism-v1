/** Opening the database. `node:sqlite` is synchronous, which suits a local demo backend. */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCHEMA_SQL, SCHEMA_VERSION } from './schema.js';

export type Db = DatabaseSync;

const here = dirname(fileURLToPath(import.meta.url));
/** apps/backend/data/scalar.db (the build folder sits next to src, so `..` is apps/backend). */
export const DEFAULT_DB_PATH = join(here, '..', 'data', 'scalar.db');

/** Create the schema in an empty database and stamp its version. */
export function migrate(db: Db): void {
  db.exec(SCHEMA_SQL);
  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}

export function schemaVersion(db: Db): number {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number } | undefined;
  return row?.user_version ?? 0;
}

/** A fresh in-memory database (tests, snapshots). */
export function openMemory(): Db {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  return db;
}

/** Open the file database, creating its folder. Returns it without seeding. */
export function openFile(path = DEFAULT_DB_PATH): Db {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON');
  return db;
}
