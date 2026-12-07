# Seam inventory and acceptance cases

How each screen gets its data today, what the backend must serve, and how we will know a screen is done.
Written before any backend code (milestone M0). Updated as milestones land.

## 1 · The seam today

`data/repository.ts` exposes `funds.list` and `companies.list / get`. **No screen calls it.** Every screen reads
`data/fixtures.js`, `data/db.js` or its own `data.ts`; several of those `data.ts` files also do arithmetic
(for example `p08-company-valuations/data.ts` scales every figure by `equityValue ÷ $56.9M`). So today:

- there is one real seam (companies and funds) and it is unused;
- the numbers on a company's valuation, cap table and financials screens are scaled or hard-coded, not computed;
- a company with no hand-built data shows empty states (Cohesity's Valuations Summary reads "no approaches").

| Screen | Reads today | Arithmetic in the screen's data? | Needs from the backend |
|---|---|---|---|
| p01 Home | `fixtures` (firm, companies) | no | companies list (exists) |
| p02 Intelligence | `db`, `fixtures`, `p02/data` | yes (portfolio roll-ups) | summaries per measurement |
| p03 Valuations (firm) | `fixtures`, `p02/data` | yes | valuation status per company |
| p04 Waterfalls (firm) | `fixtures` | no | waterfall results |
| p05 Documents (firm) | `fixtures`, `p05/data` | no | documents, jobs |
| p06 Company summary and financials | `db`, `fixtures`, `p06/data` | yes (margins, growth) | financial periods, derived ratios |
| p07 Company cap table | `db`, `fixtures`, `p07/data`, `illustrative-calcs` | yes (FD, ownership) | securities, ownership, derived shares |
| **p08 Company valuations** | `fixtures`, `p08/data`, `p07/data`, `illustrative-calcs` | **yes (`scaleOf`, hard-coded frame figures)** | **valuation, approaches, scenarios, summary** (M1) |
| p09 Company waterfall | `fixtures` | no | waterfall inputs and results |
| p10 Company documents | `fixtures`, `p03/data`, `p05/data` | no | documents |
| p11 to p16 | `fixtures`, local `data.ts` | no | account, users, grants, comp groups, audit, firm settings |

## 2 · What stays frame-faithful

ABC Co is a Figma frame that deliberately shows "Not calculated" for headline values (P5). It keeps doing so. "No empty
cells" applies to the generated companies and to Cohesity, not to the frame. Until the full migration (M3), a company the
backend has no valuation for falls back to the existing local rendering, so ABC Co does not change.

## 3 · M1 slice: Company · Valuations · Summary and Weighting (Cohesity)

**Backend serves** (`GET /api/companies/:id/valuation-summary`): the valuation (id, name, status, currency, as-of), its
approaches (type, name, weight, calibrated, enterprise value, equity value), its allocation scenarios (method,
probability, scenario equity), debt, cash, weighted equity value and weighted enterprise value, plus the validation
issues. **Writes** (`PATCH`): an approach weight or its calibrated flag; a scenario probability.

### Acceptance cases (each must pass before M1 is called done)

| # | Case | Expected |
|---|---|---|
| A1 | Open Cohesity → Valuations → Summary with the backend running | Approach rows show EV and equity from the backend; weights and probabilities as percentages; no `$0` placeholder anywhere |
| A2 | An approach with no enterprise value entered | EV and equity read "—" (not entered) or "Not calculated", never `$0` |
| A3 | Weights of included approaches sum to 100% | No banner; Weighted Equity Value equals Σ(scenario equity × probability) |
| A4 | Edit an approach weight so the total is not 100% | Warning banner names the total; values are not rescaled; Weighted Equity Value shows "Not calculated" until fixed |
| A5 | Edit an approach weight and commit | The Summary recomputes from the response; reload the page; the new weight is still there; restart the server; still there |
| A6 | Toggle an approach to calibration-only | It drops out of the summary and its weight no longer counts |
| A7 | A single scenario with probability not 100% | Reported as an issue and the weighted figures read "Not calculated"; the probability is never silently treated as 100% |
| A8 | Sign in as an auditor (`x-principal: auditor`) | Editing is refused (403), the cells render read-only |
| A9 | Static demo (Netlify draft) | The same Cohesity Summary renders from the snapshot, read-only; an edit is refused with "This demo is read-only" |
| A10 | Stop the API after load | Last data stays visible; a banner offers Retry and "Switch to demo data"; a write never appears to succeed |
| A11 | Open ABC Co → Valuations → Summary | Unchanged from the frame ("Not calculated" headline) |

### Figures (hand-worked, independent of the engine)

Cohesity inputs for the acceptance fixture (USD, measurement 2026-03-31, chosen so the weighted equity equals the
company record's equity value of 153,100,000): Debt 20,000,000 · Cash 8,000,000 · GPC EV 168,000,000 weight 60% ·
M&A comps EV 160,750,000 weight 40% · one scenario (Waterfall) probability 100%.

- Equity (GPC) = 168,000,000 − 20,000,000 + 8,000,000 = **156,000,000**
- Equity (M&A) = 160,750,000 − 20,000,000 + 8,000,000 = **148,750,000**
- Scenario equity = 0.6 × 156,000,000 + 0.4 × 148,750,000 = 93,600,000 + 59,500,000 = **153,100,000**
- Weighted equity = 153,100,000 × 1.00 = **153,100,000**
- Weighted EV = 153,100,000 + 20,000,000 − 8,000,000 = **165,100,000**
- After editing the weights to 50% / 40%: total 90%, so the scenario equity is **not calculated** and the banner reads 90.0%.

## 4 · Applicability matrix (starts here, grows with M2)

| Section | Active company | Exited / written-off | Draft valuation |
|---|---|---|---|
| Valuation summary | shown | not shown (no current valuation) | shown, values marked `Draft` in summaries |
| Cap table | shown | shown (historical) | shown |
| Daily NAV | only if `dailyNav` | not shown | n/a |

A valid empty state or an N/A row is allowed where this matrix says so; anything else empty is a defect.

## 5 · M1 results

| Case | Result | How it was checked |
|---|---|---|
| A1, A3 | pass | Browser: Cohesity Summary shows $168,000 / $156,000, $160,750 / $148,750, weighted equity $153,100, weighted EV $165,100 (thousands) |
| A2 | engine only | Covered by engine tests (missing EV gives "not entered" then "not calculated"); the Cohesity fixture has no missing EV |
| A4 | pass | Browser: GPC weight to 50% gives the "total 90.0%" banner and three "Not calculated" figures |
| A5 | pass | Browser: reload, then restart the server; the 50% weight and the banner were still there |
| A6 | engine and API tests | Calibrated approach drops out and its weight stops counting |
| A7 | engine and API tests | |
| A8 | pass | Browser with `?principal=auditor`: switches disabled, no editor opens; API test: 403 on write |
| A9 | pass | Browser, local static server with no API, and the Netlify draft |
| A10 | pass | Browser: backend stopped at load gives the "built-in sample data" banner; Retry restores the data; backend stopped after load keeps the last figures, shows the banner, and a failed edit does not appear to save |
| A11 | pass | Browser: ABC Co Valuations Summary unchanged |

## 6 · M2 results

| Check | Result |
|---|---|
| All 200 companies seeded with statements (no blank cell), the recorded number of securities, fund ownership matching the record, documents, audit trail | pass (seed invariants) |
| Weighted equity of each of the 185 valuations equals its record's equity value (the record is the independent oracle) | pass, within 1e-6 |
| Waterfall payouts add up to the equity value for every active company | pass |
| Ownership adds up (current and FD) for every company | pass |
| Approach weights are per scenario | pass; the weighting panel still shows and edits one weight per approach (the first scenario's, applied to all) until M3 |
| ABC Co keeps its frame (no valuation) | pass |
| Browser: a generated company (Captable) shows a populated Summary from the backend (DCF + GPC, two scenarios) | pass |

## 7 · M4a results (the write model, infrastructure only)

| Check | Result |
|---|---|
| Every company has one measurement, two financial versions, two cap table versions, each cap table paired with an ownership | pass (200 companies) |
| Downside actuals equal Primary, its forecast income lines are 80%; Secondary adds exactly a 10% pool and the same positions | pass |
| BUG-07 analog: switching version returns that version's data and names it | pass |
| BUG-04 analog: saving Secondary (securities or ownership) does not touch Primary; Primary's revision does not move | pass |
| A save persists, recomputes (ownership still totals 100%; the diluted total moves by exactly the new shares), and bumps the revision by exactly one | pass |
| A stale revision is a conflict and changes nothing; the fresh one saves | pass |
| Each validation rule reports its own field, together; a failed save leaves no partial change | pass |
| View-only roles are refused (403); a hidden company reads as not found | pass |
| Every write leaves an audit row naming the user, action and version | pass |
| P4: a cloned cap table, financial version or valuation is independent of its source; a cloned valuation starts as a draft | pass |
| `useEditor` with `onSave`: saved only on acknowledgement, server reasons listed, conflict flagged, retry after an outage without editing | pass (8 hook tests) |
| Screens saving through the backend | not yet (M4b); the Cap Table still saves to the browser |
