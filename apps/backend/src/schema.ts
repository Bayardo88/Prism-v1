/**
 * The database schema. SQLite owns source inputs and assumptions only; every
 * derived figure is computed by the engine on read, so an edit can never leave a
 * stale stored result (docs/backend/README.md).
 *
 * Bump SCHEMA_VERSION when the tables change: the server reseeds on a mismatch.
 */
export const SCHEMA_VERSION = 1;

export const SCHEMA_SQL = `
CREATE TABLE firms (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL
);
CREATE TABLE funds (
  id      TEXT PRIMARY KEY,
  firm_id TEXT NOT NULL REFERENCES firms(id),
  name    TEXT NOT NULL,
  vintage INTEGER NOT NULL
);
CREATE TABLE companies (
  id               TEXT PRIMARY KEY,
  firm_id          TEXT NOT NULL REFERENCES firms(id),
  fund_id          TEXT NOT NULL REFERENCES funds(id),
  name             TEXT NOT NULL,
  currency         TEXT NOT NULL DEFAULT 'USD',
  as_of            TEXT NOT NULL,
  valuation_status TEXT NOT NULL,
  record           TEXT NOT NULL
);
CREATE TABLE valuations (
  id               TEXT PRIMARY KEY,
  company_id       TEXT NOT NULL REFERENCES companies(id),
  measurement_date TEXT NOT NULL,
  name             TEXT NOT NULL,
  status           TEXT NOT NULL,
  currency         TEXT NOT NULL,
  debt             REAL,
  cash             REAL
);
CREATE TABLE approaches (
  id               TEXT PRIMARY KEY,
  valuation_id     TEXT NOT NULL REFERENCES valuations(id),
  type             TEXT NOT NULL,
  name             TEXT NOT NULL,
  weight           REAL,
  calibrated       INTEGER NOT NULL DEFAULT 0,
  enterprise_value REAL,
  position         INTEGER NOT NULL
);
CREATE TABLE scenarios (
  id           TEXT PRIMARY KEY,
  valuation_id TEXT NOT NULL REFERENCES valuations(id),
  method       TEXT NOT NULL,
  probability  REAL,
  position     INTEGER NOT NULL
);
CREATE INDEX valuations_company ON valuations(company_id);
CREATE INDEX approaches_valuation ON approaches(valuation_id);
CREATE INDEX scenarios_valuation ON scenarios(valuation_id);
`;
