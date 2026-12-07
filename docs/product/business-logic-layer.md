# The business logic layer

[`domain-logic.md`](domain-logic.md) says what a screen **means**. This file says **where that logic lives in code**
and how a new page uses it. Read it before building any product page or feature (it is the code map for
AI-GUIDE §11, P1–P10).

**One import.** A screen takes everything from `apps/product/src/domain/index.ts`. It never re-implements a rule,
never compares role strings, and never reads seed data directly. The pure rules live in `apps/core/src` (shared with
the backend) and `domain/index.ts` re-exports them. **Figures come from the backend engine** through the repository;
see [`../backend/README.md`](../backend/README.md).

```ts
import {
  useValuationContext, can, isReadOnly, summaryValue, displayValue, useResource, useEditor,
} from '../../domain/index.js';
import { createMemoryRepository } from '../../data/repository.js';
```

Evidence marks are the same as in the contract (`DOC`, `INFER`, `VERIFY`). The current Figma frames and the DS
contract outrank anything here.

## 1 · What is in the layer

| Module | Owns | Rule |
|---|---|---|
| `value.ts` | `Value`: a number or an explained absence (`not-entered`, `not-calculated`, `not-applicable`, `draft`). A real zero is a value. Never `NaN`, never `Infinity` | P5 |
| `outcome.ts` | `outcomeFromResult`: what an editor's Save learns from the server (ok, issues, conflict, retryable) | P9 |
| `dto.ts` | The shapes that cross the API (types only) | §5 |
| `model.ts`, `context.ts` | Which company, measurement, market date and version a value belongs to; clone and rollover | P1–P4 |
| `validation.ts` | Weights total 100%, breakpoints ascend, transaction date ≤ measurement date. Reports, never corrects | P7 |
| `display.ts` | `displayValue()`: a real zero, not entered, not calculated, draft | P5 |
| `reporting.ts` | `summaryValue()`: may a summary show this number? `primaryValuation()`: the valuation a measurement stands behind | P5, P8 |
| `access.ts` | Roles, grants on a firm, fund or company, `can()`, `isReadOnly()`, `visibleTo()` | P8 |
| `state.ts` | `AsyncState`: the ten states of domain-logic §5, and the DS component each uses | §5 |
| `errors.ts` | `Result` / `Problem`, and the mapping from a failure to a state | §5 |
| `useResource.ts` | Load through the repository, get back `{ state, data, problem, reload }` | §5 |
| `jobs.ts` | Long-running work: pending → in-progress → completed or failed | §5 |
| `useEditor.ts`, `useDirtyGuard.tsx` | The edit cycle, save state, unsaved-work guard. `onSave` sends the document to the server: saved only on acknowledgement, the server's reasons listed, a stale revision flagged as `conflict` | P9 |
| `illustrative-calcs.ts` | Non-authoritative demo numbers. **Import it on purpose, never extend it** | P6 |
| `data/repository.ts`, `httpRepository.ts`, `staticRepository.ts` | The data-access seam: memory (tests), the local backend over HTTP, and the read-only snapshot for the static demo | §5, P8 |
| `data/backend.tsx`, `useBackendQuery.ts`, `useBackendValuation.ts` | Which repository the app uses (chosen once at startup), the connection state (the last data stays on screen, with Retry), and the read hooks | §5 |

## 2 · Need X → use Y

| The page needs to… | Use |
|---|---|
| Know which date and version it is showing | `useValuationContext(company)`; never local state |
| Load a list or a record | `useResource(() => repo.companies.list(), [])` and render by `state` |
| Show "no access" | `state === 'forbidden'` → `EmptyState`. Never an empty list |
| Decide whether a field is editable | `isReadOnly(principal, target, ctx.viewAs)` → `useEditor({ readOnly })` |
| Hide an Export or Documents action | `can(principal, 'export' \| 'documents', target)` |
| Show a number in a summary | `const s = summaryValue(valuation, value)` then `displayValue(s.value, fmt, s.absence)` |
| Pick the headline valuation for a date | `primaryValuation(measurement)` |
| Validate input | the functions in `validation.ts`; show with `Banner issues` |
| Report a failed save or load | `fail(kind, message, fields?)`; `stateOf(problem)` picks the state |
| Show a running export or extraction | `Job`, `jobState()`, `withWatchdog()`, `shouldPoll()` |
| Fake latency to see loading states | `createMemoryRepository({ delayMs: 600 })` |

## 3 · Building a new page on the layer

1. Start from `PageTemplate` and the nearest existing screen (the forge skill's reuse ladder).
2. Resolve the principal once (a `Principal` with grants; `firmMember(id, role, firmId)` for a prototype) and the
   `Target` (`{ firmId, fundId?, companyId? }`) of what the page shows.
3. Load data through a repository, never `db` or fixtures directly. Render every `useResource` state: loading,
   empty, forbidden, serverError, ready.
4. Derive `readOnly` from `isReadOnly(...)`; pass it to `useEditor` and the page's disabled fieldset.
5. Bind every value to the context (P1). Run values headed for a summary through `summaryValue` (P5, P8).
6. Validate with `validation.ts`; never rescale or reorder what the user typed (P7).
7. Add or change a rule in the layer with a test in `domain/*.test.ts`, not in the screen.

## 4 · How access works

- A **grant** is `view`, `edit` or `admin` on one scope. A firm grant covers every fund and company in the firm;
  a fund grant covers that fund's companies. The effective level is the highest covering grant.
- A **role** can narrow a grant, never widen it. Only Firm Admin, Fund Admin and Analyst edit; an Auditor never
  edits; Limited Viewer and Document Viewer cannot export; Limited Viewer cannot open documents; only a Firm
  Admin with an admin grant manages users. No grant means no access, whatever the role. (`INFER`)
- A record hidden from the user reads as **not found**, not as a different error (`INFER`).
- `VERIFY` (do not build on it): who may move a valuation's status, and any extra editing rights for viewer
  roles on non-primary cap table versions.

## 5 · What stays out, and why

| Out | Because |
|---|---|
| Waterfall, OPM, DCF, WACC, IRR, note conversion, rounding **in a screen** | P6: the backend engine owns them (illustrative until finance signs off). A screen shows the engine's `Value`s |
| Status transition graph, publish-freezes-snapshot | `VERIFY` (domain-logic §8, §12) |
| Real sign-in, SSO, billing, queues, third-party integrations | They are not prototype behaviour. Mock the outcome (a `Principal`, a `Job`), not the mechanism |
| Paging | R15 |
| A second source of truth for a date or version | P1, P4 |

## 6 · Moving to a real API later

`ProductRepository` (`data/repository.ts`) is the only thing a screen loads through. The HTTP implementation talks to
the local backend (`npm run dev:full`); the static implementation serves a generated snapshot read only (the Netlify
demo). Both map failures with `kindFromStatus(status)`, so screens, state handling and tests do not change. A write
quotes the revision it read; a stale one is a `conflict`. Endpoint details live in `docs/backend/README.md` and the
adapters, not in screens.

## 7 · Tests

Layer rules are tested in `domain/layer.test.ts` and `data/repository.test.ts` (`npm run test:product`). A new rule
needs a test there. `npm run verify:product` must pass before a commit.
