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
| `apps/backend/src/schema.ts` | The tables (schema v2). A database of another version is refused with a message to run `npm run backend:reset` |
| `apps/backend/src/seed.ts`, `seed/` | The deterministic placeholder data: `generate.ts` builds each company from its record with a seeded generator keyed by its id; `curated.ts` holds the hand-set Cohesity and ABC Co |
| `apps/product/src/data` | `repository.ts` (the contract), `httpRepository.ts`, `staticRepository.ts`, `backend.tsx` (mode and connection state) |

Flow: screen → `useResource` / `useBackendValuation` → repository → API → service → engine + SQLite.

## What is seeded

All 200 companies, 5 funds and 8 users. Each company has two actual years, an LTM, an NTM and five projected years of
statements (no blank cell), exactly the number of securities its record says, fund ownership at its recorded percentage,
documents and an audit trail. Each active company has a valuation whose weighted equity equals its recorded equity
value (one approach's multiple is solved for it; the others are derived from their own inputs). Exited and written-off
companies have no current valuation. ABC Co is the Figma frame and keeps none ("Not calculated"). Cohesity is the
hand-worked example. Daily NAV exists where the record says the company has it. Comparable groups: one per sector.

## Endpoints

```
GET   /api/health
GET   /api/companies/:id/valuation-summary | financials | cap-table | waterfall[?equity=N] | documents | audit-log | daily-nav
GET   /api/valuations/:id/approaches/:approachId        the comparable rows and statistics, or the DCF schedule
GET   /api/users | /api/audit-log | /api/comp-groups
PATCH /api/valuations/:id/approaches/:approachId        { weight?, calibrated?, scenarioId? }
PATCH /api/valuations/:id/scenarios/:scenarioId         { probability }
```

Approach weights are per scenario (`scenario_weights`); a `weight` patch applies to every scenario unless `scenarioId` is given.
A hidden company reads as not found; a missing capability is forbidden (roles: `access.ts`).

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

M1: one valuation flow end to end (Summary and Weighting). M2: the full engine, schema v2, the seed for all 200 companies
and the endpoints above. M3 (next): move the remaining screens off their local `data.ts` onto these endpoints (each
needs a repository method), then the lint boundary that keeps maths out of screens. See `seam-inventory.md`.
