# The local backend

A small Node server that owns the prototype's data and its calculations, so a screen never computes
a valuation. It is a **local demo backend**: one process, one SQLite file, no real sign-in.

```bash
npm run dev:full          # build, start the API (127.0.0.1:4200) and the UI (:4178, /api proxied)
npm run backend:reset     # drop the database and reseed it
npm run backend:snapshot  # write the engine's responses as static JSON (apps/product/snapshot)
npm run demo:static       # assemble static-demo/, the read-only folder the Netlify demo deploys
```

Needs **Node 24 or newer** (built-in `node:sqlite`, tested on 24.16.0). The server refuses to start on an
older Node. `node:sqlite` is still flagged experimental on some builds; Node prints a warning.

## Layout

| Path | What it is |
|---|---|
| `apps/core` | Shared pure rules: access, errors, state, jobs, validation, reporting, the `Value` envelope, API types. No React, no I/O. Used by the product and the backend |
| `apps/backend/src/engine` | The maths (financials, comps, DCF, cap table, waterfall, OPM, returns, sensitivity). Pure functions, no I/O, tested against hand-worked or independently computed values. Rules and formulas: `engine-notes.md` |
| `apps/backend/src/services` | Reads inputs, checks access with the shared rules, calls the engine, returns a `Result` |
| `apps/backend/src/api/handler.ts` | The API as one pure function (request in, response out). The Node server wraps it |
| `apps/backend/src/schema.ts` | The tables (schema v3). A database of another version is refused with a message to run `npm run backend:reset` |
| `apps/backend/src/seed.ts`, `seed/` | The deterministic placeholder data: `generate.ts` builds each company from its record with a seeded generator keyed by its id; `curated.ts` holds the hand-set Cohesity and ABC Co |
| `apps/product/src/data` | `repository.ts` (the contract), `httpRepository.ts`, `staticRepository.ts`, `backend.tsx` (mode and connection state) |

Flow: screen → `useResource` / `useBackendValuation` → repository → API → service → engine + SQLite.

## What is seeded

All 200 companies, 5 funds and 8 users, with the versions above. Each company has two actual years, an LTM, an NTM and five projected years of
statements (no blank cell), exactly the number of securities its record says, fund ownership at its recorded percentage,
documents and an audit trail. Each active company has a valuation whose weighted equity equals its recorded equity
value (one approach's multiple is solved for it; the others are derived from their own inputs). Exited and written-off
companies have no current valuation. ABC Co is the Figma frame and keeps none ("Not calculated"). Cohesity is the
hand-worked example. Daily NAV exists where the record says the company has it. Comparable groups: one per sector.

## Versions

Each company has one measurement (its as-of date), and on it two financial versions (`fin-primary`, `fin-downside`) and two
cap table versions (`ct-primary`, `ct-secondary`). The keys are the product's, so a page's context ids are the backend's.
A cap table version and its paired Fund Ownership are one record (`cap_table_versions`), so the 1:1 pairing is structural.
Downside is Primary with every **forecast** income-statement line at 80% (actuals never differ by scenario). Secondary is
Primary plus an option pool of 10% of the base shares. Reads take a context: `?measurement=&financial=&capTable=` (the
defaults are the latest measurement and each kind's first version; an unknown one is not found).

## Endpoints

```
GET   /api/health
GET   /api/companies/:id/valuation-summary
GET   /api/companies/:id/versions[?measurement=]
GET   /api/companies/:id/financials | cap-table | waterfall[?equity=N]      each takes ?measurement=&financial=&capTable=
GET   /api/companies/:id/documents | audit-log | daily-nav
GET   /api/valuations/:id/approaches/:approachId        the comparable rows and statistics, or the DCF schedule
GET   /api/users | /api/audit-log | /api/comp-groups
PATCH /api/valuations/:id/approaches/:approachId        { weight?, calibrated?, scenarioId? }
PATCH /api/valuations/:id/scenarios/:scenarioId         { probability }
PUT   /api/companies/:id/cap-tables/:key/securities     { revision, securities, measurement? }   replace-set
PUT   /api/companies/:id/cap-tables/:key/ownership      { revision, positions, measurement? }    replace-set
POST  /api/companies/:id/versions                       { kind, fromKey, name, measurement? }    Save as New Version
```

Approach weights are per scenario (`scenario_weights`); a `weight` patch applies to every scenario unless `scenarioId` is given.
A hidden company reads as not found; a missing capability is forbidden (roles: `access.ts`).

## The write model

Saves are whole documents, the way the editors work: the page edits a copy and Save sends it (valuation weights save at
once, as in the product). The server validates (the shared rules; authoritative), applies the change in one transaction,
bumps the revision, appends an audit row, and answers with the recomputed cap table.

- **Revision.** A save quotes the revision it read. A stale one is `conflict` (409) and changes nothing; the page offers
  Reload instead of overwriting. One revision covers a cap table version and its paired ownership.
- **Replace-set securities.** A known `id` is updated (only the fields sent; the rest are kept), a stored `id` that is not
  sent is deleted, an entry without an `id` is inserted. A security that still has fund ownership positions cannot be
  removed. Rules: name required and unique (case-insensitive); type one of `common`, `preferred`, `option`, `warrant`,
  `unissued-options`, `note`; numbers finite and 0 or more; conversion rate and liquidation multiple above 0; dividend rate a
  fraction; whole-number seniority and periods; dates `YYYY-MM-DD` and not after the measurement date. Blank fields are
  allowed (a new column is "not entered", P5).
- **Replace-set positions.** One per (fund, security); shares not above the security's; `investedOn` not after the
  measurement date; funds and securities must exist.
- **Save as New Version (P4).** A copy under a new key; the original is untouched. A cap table copy gets its own paired
  ownership (`<name> Fund Ownership`); a valuation copy starts as `draft`. A duplicate name is a validation problem.
- **Errors** are `Problem`s: 422 with per-field messages (`securities[2].name`), 409 conflict, 403 view-only, 404 hidden.
  Validation reports; it never corrects (P7).
- **Audit.** Every write (and each valuation edit) adds a row: the user (mapped from the principal's role), the action, and
  what changed. The Audit Log screen will show real changes.
- **Not locked.** Publishing or finalising a valuation does not freeze its inputs (domain-logic §8, §12 `VERIFY`).
- **Not yet.** Fund Ownership and ledger editors beyond the replace-set endpoint, rollover, the market date, deleting a
  version, and switching the screens over (they still save to the browser until M4b).

The client side: `useEditor` takes an optional `onSave`. With it, Save waits for the server, says "saved" only when
acknowledged, lists the server's reasons on a refusal, and sets `conflict` for a stale revision; `outcomeFromResult`
(in `apps/core`) maps a result to that. Without it, the Save is simulated as before.

## What the database owns

Source inputs and assumptions only. **Every derived figure is computed by the engine on read**, so an edit can
never leave a stale stored result.

## The data contract

- A figure is a `Value`: `{ kind: 'value', value }` or `{ kind: 'absent', absence }` with `absence` one of
  `not-entered`, `not-calculated`, `not-applicable`, `draft`. A real zero is `value: 0`. A missing input is never 0.
  A ratio over zero is `not-applicable`.
- Amounts are full currency units in the company's reporting currency. Thousands and millions are display only.
- Percentages, weights and probabilities are fractions (0.6 is 60%).
- Dates are ISO. Full precision is kept; rounding happens at display.
- Included approach weights total 1 and so do scenario probabilities (tolerance 1e-6). Off-total is reported in words and
  the figure that depends on it is `not-calculated`. Nothing is rescaled.

## Modes and connection state

The mode is chosen once at startup from `apps/product/product-config.json` (`api` locally, `static` for the demo). With
no file it is `api` on localhost and `static` elsewhere.

- **api**: the app probes `GET /api/health` (1.5 s, body validated, so an HTML page from a catch-all rewrite is not
  mistaken for the API). If the API is down at load, or is lost later, the last loaded data stays on screen (or the
  screen's built-in sample data if nothing loaded), a banner offers **Retry** and **Switch to demo data**, and a write
  never appears to save.
- **static**: reads the snapshot, read only. Every write is refused with "This demo is read-only".

## Security, plainly

- The server binds to `127.0.0.1` only.
- `x-principal` (a role name, or `none`) is a **local role switch for demos, not authentication**. Use
  `index.html?principal=auditor` to try another role. Never expose this server to a network.
- The snapshot and curated fixtures are a publication surface: review them for private source material before they
  are committed or deployed.

## Status (VERIFY items, not decided by product)

- Publishing or finalising a valuation does not lock its inputs yet (domain-logic §8, §12). A snapshot of a final
  valuation's inputs and results is planned, behind that decision.
- The engine implements textbook formulas; finance sign-off is still pending (P6). Figures are illustrative.

## Milestones

M1: one valuation flow end to end (Summary and Weighting). M2: the full engine, the seed for all 200 companies and the read
endpoints. M3a: the repository seam and both Waterfall screens. M4a: versions and the write model (this). Next: move the
Cap Table, Fund Ownership and ledger screens onto it (M4b), the firm tables, and then: move the remaining screens off their local `data.ts` onto these endpoints (each
needs a repository method), then the lint boundary that keeps maths out of screens. See `seam-inventory.md`.
