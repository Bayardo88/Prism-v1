/**
 * The database schema. SQLite owns source inputs and assumptions only; every
 * derived figure is computed by the engine on read, so an edit can never leave a
 * stale stored result (docs/backend/README.md).
 *
 * Bump SCHEMA_VERSION when the tables change: the server refuses a database of another
 * version and asks for `npm run backend:reset`.
 *
 * Money is in full units of the company's reporting currency. Percentages, weights and
 * probabilities are fractions. Dates are ISO.
 */
export const SCHEMA_VERSION = 3;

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
  fiscal_year_end_month INTEGER NOT NULL DEFAULT 12,
  fiscal_year_end_day   INTEGER NOT NULL DEFAULT 31,
  valuation_status TEXT NOT NULL,
  record           TEXT NOT NULL
);

-- A measurement date, and the market date that is independent of it (P2).
CREATE TABLE measurements (
  company_id  TEXT NOT NULL REFERENCES companies(id),
  date        TEXT NOT NULL,
  market_date TEXT NOT NULL,
  PRIMARY KEY (company_id, date)
);
-- Versions of a measurement. uid is company|measurement|key. Keys are the product's (fin-primary, ct-primary, ...).
CREATE TABLE financial_versions (
  uid              TEXT PRIMARY KEY,
  company_id       TEXT NOT NULL REFERENCES companies(id),
  measurement_date TEXT NOT NULL,
  key              TEXT NOT NULL,
  name             TEXT NOT NULL,
  scenario         TEXT NOT NULL,
  UNIQUE (company_id, measurement_date, key)
);
-- A cap table version and its paired Fund Ownership are one record: the pairing is structural (P4, 1:1).
-- revision bumps on every save of its securities or its ownership; a save must quote the one it read.
CREATE TABLE cap_table_versions (
  uid              TEXT PRIMARY KEY,
  company_id       TEXT NOT NULL REFERENCES companies(id),
  measurement_date TEXT NOT NULL,
  key              TEXT NOT NULL,
  name             TEXT NOT NULL,
  scenario         TEXT NOT NULL,
  ownership_key    TEXT NOT NULL,
  ownership_name   TEXT NOT NULL,
  revision         INTEGER NOT NULL DEFAULT 1,
  UNIQUE (company_id, measurement_date, key)
);

-- Financial statements: one row per period. kind FY (a fiscal year), LTM or NTM at the measurement date.
CREATE TABLE financial_periods (
  id            TEXT PRIMARY KEY,
  company_id    TEXT NOT NULL REFERENCES companies(id),
  financial_version_uid TEXT NOT NULL REFERENCES financial_versions(uid),
  kind          TEXT NOT NULL,
  period_end    TEXT NOT NULL,
  is_projection INTEGER NOT NULL DEFAULT 0,
  revenue       REAL,
  cost_of_sales REAL,
  operating_expenses REAL,
  depreciation  REAL,
  amortization  REAL,
  interest      REAL,
  other_expense REAL,
  taxes         REAL,
  capex         REAL,
  intangibles   REAL,
  nwc           REAL,
  cash          REAL,
  debt          REAL
);

-- The cap table: one row per security.
CREATE TABLE securities (
  id               TEXT PRIMARY KEY,
  company_id       TEXT NOT NULL REFERENCES companies(id),
  cap_table_version_uid TEXT NOT NULL REFERENCES cap_table_versions(uid),
  name             TEXT NOT NULL,
  type             TEXT NOT NULL,
  investment_date  TEXT,
  shares           REAL,
  conversion_rate  REAL NOT NULL DEFAULT 1,
  original_issue_price REAL,
  liquidation_multiple REAL NOT NULL DEFAULT 1,
  seniority        INTEGER,
  participating    INTEGER NOT NULL DEFAULT 0,
  participation_cap REAL,
  strike           REAL,
  dividend_rate    REAL,
  dividend_periods INTEGER,
  dividend_pik     INTEGER NOT NULL DEFAULT 0,
  dividend_start   TEXT,
  position         INTEGER NOT NULL
);
CREATE TABLE fund_ownership (
  company_id  TEXT NOT NULL REFERENCES companies(id),
  cap_table_version_uid TEXT NOT NULL REFERENCES cap_table_versions(uid),
  fund_id     TEXT NOT NULL REFERENCES funds(id),
  security_id TEXT NOT NULL REFERENCES securities(id),
  shares      REAL NOT NULL,
  invested    REAL NOT NULL,
  invested_on TEXT NOT NULL,
  PRIMARY KEY (cap_table_version_uid, fund_id, security_id)
);

-- A valuation at a measurement date, its approaches, comparable rows and scenarios.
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
  calibrated       INTEGER NOT NULL DEFAULT 0,
  position         INTEGER NOT NULL,
  -- comps and transactions: which subject metric, which statistic (or a specified multiple)
  metric           TEXT,
  selection        TEXT,
  specified_multiple REAL,
  -- external and reference approaches: an enterprise value entered by the user
  entered_ev       REAL,
  -- DCF inputs
  cost_of_equity   REAL,
  cost_of_debt     REAL,
  debt_weight      REAL,
  tax_rate         REAL,
  terminal_method  TEXT,
  terminal_growth  REAL,
  terminal_multiple REAL,
  nol_pre          REAL,
  nol_post         REAL
);
CREATE TABLE comps (
  id          TEXT PRIMARY KEY,
  approach_id TEXT NOT NULL REFERENCES approaches(id),
  name        TEXT NOT NULL,
  ev          REAL,
  revenue     REAL,
  ebitda      REAL,
  enabled     INTEGER NOT NULL DEFAULT 1,
  position    INTEGER NOT NULL
);
CREATE TABLE scenarios (
  id           TEXT PRIMARY KEY,
  valuation_id TEXT NOT NULL REFERENCES valuations(id),
  method       TEXT NOT NULL,
  probability  REAL,
  position     INTEGER NOT NULL
);
CREATE TABLE scenario_weights (
  scenario_id TEXT NOT NULL REFERENCES scenarios(id),
  approach_id TEXT NOT NULL REFERENCES approaches(id),
  weight      REAL,
  PRIMARY KEY (scenario_id, approach_id)
);

-- Firm-level and supporting data.
CREATE TABLE users (
  id      TEXT PRIMARY KEY,
  firm_id TEXT NOT NULL REFERENCES firms(id),
  name    TEXT NOT NULL,
  email   TEXT NOT NULL,
  role    TEXT NOT NULL
);
CREATE TABLE grants (
  user_id    TEXT NOT NULL REFERENCES users(id),
  scope_type TEXT NOT NULL,
  scope_id   TEXT NOT NULL,
  level      TEXT NOT NULL
);
CREATE TABLE documents (
  id         TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id),
  name       TEXT NOT NULL,
  kind       TEXT NOT NULL,
  added_on   TEXT NOT NULL,
  size_kb    INTEGER NOT NULL,
  status     TEXT NOT NULL
);
CREATE TABLE audit_log (
  id         TEXT PRIMARY KEY,
  company_id TEXT REFERENCES companies(id),
  user_id    TEXT NOT NULL REFERENCES users(id),
  action     TEXT NOT NULL,
  entity     TEXT NOT NULL,
  at         TEXT NOT NULL
);
CREATE TABLE comp_groups (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL
);
CREATE TABLE comp_group_members (
  group_id   TEXT NOT NULL REFERENCES comp_groups(id),
  company_id TEXT NOT NULL REFERENCES companies(id),
  PRIMARY KEY (group_id, company_id)
);
CREATE TABLE daily_nav (
  company_id    TEXT NOT NULL REFERENCES companies(id),
  date          TEXT NOT NULL,
  nav_per_share REAL NOT NULL,
  PRIMARY KEY (company_id, date)
);

CREATE INDEX periods_version ON financial_periods(financial_version_uid);
CREATE INDEX securities_version ON securities(cap_table_version_uid);
CREATE INDEX ownership_version ON fund_ownership(cap_table_version_uid);
CREATE INDEX valuations_company ON valuations(company_id);
CREATE INDEX approaches_valuation ON approaches(valuation_id);
CREATE INDEX comps_approach ON comps(approach_id);
CREATE INDEX scenarios_valuation ON scenarios(valuation_id);
CREATE INDEX documents_company ON documents(company_id);
CREATE INDEX audit_company ON audit_log(company_id);
`;
