# Implementation plan: closing the gaps between Prism-v1 and the Scalar app

**Status:** Draft for review · **Date:** 2026-11-05
**Repos:** [`scalartech/Prism-v1`](https://github.com/scalartech/Prism-v1) (`main` @ `6089ae4`) ·
[`scalartech/app`](https://github.com/scalartech/app) (`frontend/` @ `a912afd0`)
**Input:** the Prism ↔ App gap audit (published as a private Artifact, 2026-11-05).

This plan covers two tracks that run side by side:

- **Track A, Prism-v1:** add the pages and components the app has and Prism does not, so the
  design system describes the whole product.
- **Track B, app:** make the app consume `@scalar/design-system` directly (tokens,
  stylesheet, components) instead of its hand-kept copy, then migrate screens onto it.

Nothing in this document changes code. It is a plan to be reviewed, sized and turned into tickets.

---

## Contents

1. [Goals and non-goals](#1-goals-and-non-goals)
2. [Decisions needed before work starts](#2-decisions-needed-before-work-starts)
3. [Phase overview](#3-phase-overview)
4. [Track A: Prism-v1](#4-track-a-prism-v1)
5. [Track B: the app](#5-track-b-the-app)
6. [Sequencing and dependencies](#6-sequencing-and-dependencies)
7. [Definition of done](#7-definition-of-done)
8. [Risks](#8-risks)
9. [Ticket backlog](#9-ticket-backlog)

---

## 1. Goals and non-goals

**Goals**

1. Every production page in the app has a counterpart in Prism's `apps/product` prototype
   (a Figma-backed screen or a documented prototype).
2. Every reusable UI pattern the app needs exists as a Prism component that meets
   [`docs/component-contract.md`](../component-contract.md).
3. The app reads every token from `@scalar/design-system`. The hand-maintained
   `frontend/src/theme/prismDesignTokens.ts` is deleted.
4. New app UI is built from Prism components. Existing UI moves over screen by screen,
   behind the app's current `components/ui` import path so call sites change as little as possible.

**Non-goals**

- Rewriting the spreadsheet engine (`ScalarSpreadsheet`, `@scalartech/react-datasheet`,
  formulas, cell annotations). It stays app code. Prism only supplies its cell styling and
  tokens.
- Changing backend APIs or the OpenAPI client.
- Removing MUI from the app in this plan. MUI is retired component by component as Prism
  replacements land. A full removal is a later decision.

---

## 2. Decisions needed before work starts

| # | Decision | Options | Recommendation | Owner |
|---|---|---|---|---|
| D1 | **How the app installs Prism.** `@scalar/design-system` is `"private": true` with no registry. | (a) GitHub Packages under `@scalartech`; (b) git dependency pinned to a tag; (c) monorepo workspace | **(a) GitHub Packages.** Versioned releases through the existing changesets flow, and the app can pin and upgrade on its own schedule | Platform / DS lead |
| D2 | **Workboard dark theme vs Prism rule R14** ("pages are always light"). The app's Workboard runs a dark theme (`prismDarkNavigationPalette.ts`, `ThemeModeControl`). | (a) Workboard moves to light; (b) Prism adds an approved dark scope for Workboard only; (c) keep the app's dark override outside Prism | Product + design call. **(a)** is the cheapest and matches the contract. **(b)** needs Figma dark-mode values and an AI-GUIDE amendment | Design lead |
| D3 | **Figma coverage for new pages.** Prism screens are transcribed from the Scalar-full-product Figma file. The missing pages have no frames. | (a) Design new frames first, then code; (b) code as `prototypes/` first, design catches up | **(b) for parity screens** (the app already defines the behaviour), **(a) for anything that changes behaviour** | Design lead |
| D4 | **Package name.** Publishing may need the name `@scalartech/design-system` to match the GitHub org scope. | Keep `@scalar/…` or rename | Rename at first publish, with a changeset | DS lead |
| D5 | **Tests and stories in the app.** The app's `AGENTS.md` says not to add tests or stories unless asked. | Approve them for migration PRs | **Approve.** Migrated components need visual and a11y checks | App tech lead |

---

## 3. Phase overview

| Phase | Name | Track A (Prism-v1) | Track B (app) | Exit criterion |
|---|---|---|---|---|
| **0** | Foundations | Reconcile tokens; publish the package | Install the package; delete the token copy | App builds against published Prism tokens; zero token drift |
| **1** | Missing components | Build the 10 missing library components | Adapter layer in `components/ui` | Every audit component gap closed in Prism and re-exported in the app |
| **2** | Missing pages | Prototype the 9 missing areas plus the 3 partial ones | Migrate shared chrome (nav, layout, dialogs) | Prism catalog covers every app route |
| **3** | Screen migration | Support fixes from migration feedback | Migrate screens area by area | Each migrated area has no raw hex and no direct `@mui/material` imports |
| **4** | Guardrails and cleanup | Docs, migration guide | Lint rules on, legacy theme removed | `verify` gates in both repos block regressions |

---

## 4. Track A: Prism-v1

All work follows `CLAUDE.md`, `AI-GUIDE.md` (R1–R15), `docs/component-contract.md`, and for
product screens `docs/product/domain-logic.md` (P1–P10) and `docs/page-template.md` §6.
Product screens are built with the `scalar-forge` skill, each scoped first with `scalar-brief`.
`npm run verify` and `npm run verify:product` must pass on every PR.

### A0 · Foundations

| ID | Task | Detail | Size |
|---|---|---|---|
| A0.1 | **Settle the token differences** | Decide each difference the audit found: pink ramp (app `#EC4899` vs Prism `#e4287c`), blue 500 (`#2A3FE4` vs `#2a3ef4`), Text/disabled (`#CBD5E1` vs `#94a3b8`), link colour (brand-800 vs brand-600), coffee ramp (app only), olive and teal (Prism only). **Figma is the source of truth.** Where the app is right, change Figma, then `tokens.css`, `npm run gen:tokens`, `node scripts/gen-docs.mjs` | S |
| A0.2 | **Export a semantic token map for MUI consumers** | Add an export (e.g. `@scalar/design-system/tokens/mui`) that resolves semantic tokens to values for a light MUI theme. Built from `src/tokens/generated.ts` and never hand-written. Primitives stay unexported (rule 4) | M |
| A0.3 | **Publish the package** | Per D1/D4: remove `"private": true`, add `publishConfig`, a release workflow (changesets → GitHub Packages), and run `npm run pack:smoke` in CI. First release `1.2.0` | M |
| A0.4 | **Isolate global CSS** | `scalar.css` includes `base.css` and `:root` token blocks. Audit `base.css` for element selectors that would restyle MUI markup (`button`, `a`, `h1`–`h6`, `input`). Move them under `.scalar-root` or a `@layer scalar` so the app can load the stylesheet without side effects | S |
| A0.5 | **React 19 check** | The app runs React 19.1. Prism peers on `>=18`. Add a React 19 job to the test matrix and fix any `forwardRef` / ref-as-prop warnings | S |

### A1 · Missing library components

Each component needs: `forwardRef`, native props with `...rest`, merged `className`, an exported
props type, `asChild` on triggers, the keyboard model for its ARIA role, a test (axe +
keyboard + ref/className passthrough) and a story. Figma first where a frame exists.

| ID | Component | Replaces in the app | Notes | Size |
|---|---|---|---|---|
| A1.1 | `GuidedTour` + `GuidedTourProvider` + `useGuidedTour` | `components/ui/GuidedTour`, `FirmDocuments/tours`, `FirmBaseLayout/tours` | Step popover anchored to a target, scrim cut-out, focus trap through `useOverlay`, Esc to close, step counter, "Don't show again" | L |
| A1.2 | `OtpInput` | `Auth/components/OTP`, `AuthenticationInput` | Segmented code field, paste-to-fill, `autocomplete="one-time-code"`, one accessible label for the group | M |
| A1.3 | `PasswordField` + `PasswordRequirements` | `AuthPasswordField`, `AuthPasswordRequirements` | Show/hide toggle, live checklist with `aria-live` | M |
| A1.4 | `AuthLayout` (template) | `AuthSurface`, `AuthPageStack`, `AuthFormHeader` | Centred card template like `PageTemplate`, with header, body, footer link slots | M |
| A1.5 | `SelectionList` / `FirmSelector` | `AuthSelectionList`, `FirmSelector`, `WorkspaceSelector`, `CompanySelector` | Listbox with roving focus, pin action, search. May extend `FirmSwitcherTile` | M |
| A1.6 | `FileViewer` | `components/FileViewer` | Body for the existing `DocumentViewerHeader`: PDF/image preview, zoom using `ZoomControl`, page nav, loading and error states | L |
| A1.7 | `JsonView` | `components/JsonView` | Read-only collapsible tree, built on `Tree` | S |
| A1.8 | `EffortSelector` | `components/EffortSelector` | AI effort control. Probably a `SegmentedControl` variant with the AI tone | S |
| A1.9 | `AISuggestionChip` | `components/AISuggestionChip` | `Chip` with the AI tone, accept and dismiss actions | S |
| A1.10 | `UnsavedChangesGuard` | `components/UnsavedChanges` | Composes `ConfirmationDialog` with a router-agnostic `useBlocker`-style hook | S |

**Partial matches.** Extend these instead of adding new components:

| ID | Extend | To cover |
|---|---|---|
| A1.11 | `DirectoryGroup` / `CompanyDropdownPanel` | `EntityListPanel` (searchable, grouped entity list with a selection) |
| A1.12 | `ProductTile` / `Workspaces` | `AppSwitcher` (Valuations ↔ Workboard switch in the primary nav) |
| A1.13 | `DateMenu` | Measurement-date create, delete and missing states (`MeasurementDates`, `DeleteMeasurementDate`, `MissingMeasurementDateMessage`) |

### A2 · Missing product pages

Each area becomes a folder under `apps/product/src/screens/`, routes in
`apps/product/src/routes.ts` (never hand-typed strings), entries in `registry.ts`, a
`docs/product/pages/NN-*.md` page doc and a regenerated catalog (`npm run product:catalog`).
Per D3, parity screens start under `screens/prototypes/` and move to a numbered folder once
Figma frames exist.

| ID | Area | Screens and states to build | Prism pieces it uses | Size |
|---|---|---|---|---|
| A2.1 | **Workboard** (largest gap) | Workboard table + model views + filters; Fulfilment leaderboard; User groups; Google Calendar settings; Overview; Information (info requests); Operations (status tracker, change log, valuation deal info); Settings; Subscription; Account settings; Assignment rules | Existing `workboard/*` components, `DataGrid`, `FilterBar`, `WorkCalendar`, `WorkTimeline`, `ValuationModal`, `StepAssignMenu`, `PageTemplate` | XL, split into 4 tickets |
| A2.2 | **Auth** | Sign in, Sign up, Reset password, Set new password, Activate account, Resend activation, SSO error, SSO exchange (loading), OAuth consent, MCP Connect, Firm/workspace selector, 2FA challenge (OTP, backup code, recovery code) | A1.2–A1.5, `BackupCodes`, `Alert` | L |
| A2.3 | **Valuation approaches** | DCF, Future Exit, OPM Calculator, Range/Sensitivity, Guideline Calibration. Also promote the 4 existing approach prototypes (External, SSV, Public Comps, Transaction Comps) | `DataGrid`, `EditCell`, `FormulaMode`, `WeightingPanel`, charts. Formulas stay out of UI code (P-rules) | L |
| A2.4 | **Fund Investments** | Fund investment Summary, Documents, Market Adjustment; Fund Summary | `PageTemplate`, `DataGrid`, `Files` | M |
| A2.5 | **Financials: Performance Metrics** | Performance Metrics tab + widget drawer | `FinancialGrid`, `Drawer`, charts | M |
| A2.6 | **Account: Active Sessions** | Session list, revoke one, revoke all others; admin view of another user's account settings | `DataGrid`, `ConfirmationDialog` | S |
| A2.7 | **Firm settings: Daily NAV setup wizard** | Multi-step setup | `Stepper`, form patterns | M |
| A2.8 | **Admin: Common Company Profiles** | List, edit dialog, confirmation banner | `DataGrid`, `Modal`, `Alert` | M |
| A2.9 | **Request portal: delegation** | Add the delegate modal and delegation section to the `request-portal` prototype | `Modal`, `Combobox` | S |
| A2.10 | **Document generation jobs** | Job table, create modal, results modal (beside Exports and Final Report) | `DataGrid`, `Modal`, `AiOutline` | M |
| A2.11 | **Merge `feat/company-documents-requests`** | Firm Requests, Reports detail, company Exports and Final Report close the Firm Requests gap | n/a | in flight |

### A3 · Documentation

| ID | Task |
|---|---|
| A3.1 | `docs/migration/app-adoption.md`: an MUI → Prism mapping table (one row per app `components/ui` wrapper) and the adapter pattern from B1 |
| A3.2 | Update `AI-GUIDE.md` decision tables with the new components and, if D2 is (b), the Workboard dark scope |
| A3.3 | Add the new areas to `docs/product/README.md` and `docs/navigation-3-tier-system.md` |

---

## 5. Track B: the app

All work follows `frontend/AGENTS.md` (minimal scoped changes, no new dependencies without
saying so first, update Playwright page objects when selectors change). Each step is its own
PR, kept small enough to review.

### B0 · Foundations

| ID | Task | Detail | Size |
|---|---|---|---|
| B0.1 | **Install the package** | `yarn add @scalartech/design-system` (per D1), plus `.npmrc` registry auth for CI and Docker (`Dockerfile`, `Dockerfile.e2e`). Report the lockfile change in the PR per the dependency policy | S |
| B0.2 | **Load the stylesheet and provider** | Import `@scalartech/design-system/styles.css` (name per D4) once in `src/index.tsx`. Wrap the tree in `ScalarProvider` (light mode) inside the existing MUI `ThemeProvider` in `src/App.tsx` | S |
| B0.3 | **Drive the MUI theme from Prism** | Rewrite `src/theme/PrismThemeProvider.tsx` to read values from the A0.2 export instead of `prismDesignTokens.ts`. Keep the MUI theme shape so existing MUI components restyle with no call-site changes | M |
| B0.4 | **Delete the token copy** | Remove `src/theme/prismDesignTokens.ts`. Move the ~50 importers onto the semantic export. Any import of a primitive ramp (`BRAND[500]`, `PINK[700]`, …) becomes the matching semantic token | M |
| B0.5 | **Workboard theme** | Apply D2: remove `prismDarkNavigationPalette.ts` and `ThemeModeControl` (option a), or point them at the Prism dark scope (option b) | S–M |
| B0.6 | **Visual baseline** | Before B0.3 merges, capture Playwright screenshots of every top-level route so token changes show up as reviewable diffs | S |

### B1 · Adapter layer in `components/ui`

The app already funnels about 316 files through `components/ui`. Make that folder the seam:
each wrapper re-exports or thinly wraps the Prism component and keeps its current props where it
can, so call sites don't change.

| ID | App wrapper (`components/ui/…`) | Becomes | Size |
|---|---|---|---|
| B1.1 | `Button`, `IconButton` | `Button`, `ButtonIcon` | S |
| B1.2 | `Text` | `Typography` (`variant`, not `role`) | S |
| B1.3 | `Input`, `InputLabel`, `InputAdornment`, `FormHelperText` | `Input`, `FormField` | M |
| B1.4 | `Checkbox`, `Radio` | `Checkbox`, `Radio` | S |
| B1.5 | `Dialog`, `Modal`, `DialogSearchableMultiSelect` | `Modal`, `ComboboxMulti` | M |
| B1.6 | `Tooltip`, `OverflowTooltip` | `Tooltip` (with its truncation mode) | S |
| B1.7 | `Alert`, `Skeleton`, `LoadingState` | `Alert`, `Skeleton`, `EmptyState` | S |
| B1.8 | `Avatar`, `Divider`, `Card`, `TextLink`, `MenuItem`, `List` | `Avatar`, `Divider`, `Card`, `Link`, `ActionMenu` items | S |
| B1.9 | `TabNavigation`, `PrimaryNavigation`, `SecondaryNavigation`, `TertiaryNavigation`, `Navigation` | `Tabs`, header `Chrome` (`PrimaryMenu`, `SecondaryMenu`, `TertiaryMenu`) | L |
| B1.10 | `WorkspacePaneLayout` | `WorkspaceDrawer` | M |
| B1.11 | `FileUploadDropzone`, `FileTypeIcon`, `FileRowActions`, `FileInlineRename` | `Dropzone`, `FileTypeBadge`, `FileRow` / `RowActions`, `InlineEdit` | M |
| B1.12 | `AccessLevelSelect` | `RoleSelector` | S |
| B1.13 | `ScrollHiddenItemsHint` | `ScrollHintPill` | S |
| B1.14 | `GuidedTour`, `AuthSurface`, `EntityListPanel` | A1.1, A1.4, A1.11 once released | M |
| B1.15 | `Box`, `Stack`, `Grid` | **Keep** for now. Layout helpers, not visual. Retire in B4 | n/a |

Legacy components outside `components/ui` move the same way. The main ones are
`components/Dialogs`, `DatePickers`, `Charts` (→ Prism charts with `useChartTokens`; never pass
`var()` strings to Chart.js), `NotificationCenter`, `ZoomControl`, `SplitFab` (→ `SpeedDial`),
`ShortcutHelper` (→ `KeyHint`), `CurrencyMenu` (→ `CurrencySelector`) and `Stepper`.

### B2 · Shared chrome

| ID | Task | Size |
|---|---|---|
| B2.1 | Rebuild `layouts/FirmBaseLayout` on `PageTemplate`: primary, secondary and tertiary nav, the docked drawer, SuperSearch → `GlobalSearch` | L |
| B2.2 | Move `layouts/AuthLayout` onto A1.4 `AuthLayout` | M |
| B2.3 | Move `dashboard409a/layouts/DashboardLayout` (Workboard) onto `PageTemplate` per D2 | L |
| B2.4 | Update Playwright page objects for any changed selectors in the same PRs | ongoing |

### B3 · Screen migration, area by area

Order follows traffic and risk. Each area is one epic. "Done" means no raw hex, no direct
`@mui/material` import in the area's folder, all tables render every row (R15, no
`Pagination`), and the Playwright suite passes.

| Order | Area (app folder) | Prism reference screen | Notes |
|---|---|---|---|
| 1 | Home (`pages/Home`) | `p01-home` | Small; proves the pattern |
| 2 | Intelligence (`pages/Intelligence`) | `p02-intelligence` | Summaries grid, Schedule of Investments, Daily NAV |
| 3 | Firm Valuations, Waterfalls (`pages/FirmValuations`, `pages/Firms/FirmWaterfall.tsx`) | `p03`, `p04` | |
| 4 | Documents (`pages/Documents`, `FirmDocuments`) | `p05`, `p10` | Uses A1.1 tours and A1.6 viewer |
| 5 | Company Summary and Financials (`pages/Portfolio`, `pages/Financials`) | `p06` + A2.5 | |
| 6 | Cap Table (`pages/CapTable`) | `p07` | Spreadsheet stays; restyle cells only |
| 7 | Company Valuations and approaches (`pages/Valuations`, `pages/ValuationsAllocation`) | `p08` + A2.3 | Biggest; split per approach |
| 8 | Company Waterfall (`pages/Waterfall`) | `p09` | |
| 9 | Account, User Management, Comp Groups, Audit Logs, Firm settings | `p12`–`p16` + A2.6, A2.7 | |
| 10 | Auth (`pages/Auth`, `SsoError`, `OAuthAuthorize`, `MCPConnect`) | A2.2 | |
| 11 | Workboard (`dashboard409a`) | A2.1 | Depends on D2 |
| 12 | Fund Investments, Funds, Common Company Profiles, Process Management, Document Generation Jobs | A2.4, A2.8, A2.9, A2.10 | |

### B4 · Guardrails and cleanup

| ID | Task |
|---|---|
| B4.1 | ESLint `no-restricted-imports`: block `@mui/material` in migrated folders (allow-list grows per area) |
| B4.2 | Lint rule or CI script that fails on raw hex outside `src/theme` (about 180 files today; warn first, error once each area migrates) |
| B4.3 | Remove `src/theme/palette.ts`, `dashboardDarkPalette.ts` and `src/theme/overrides/*` once nothing imports them |
| B4.4 | Renovate/Dependabot rule for `@scalartech/design-system` so Prism releases land as PRs |
| B4.5 | Update `frontend/AGENTS.md`: build new UI from Prism, link to `AI-GUIDE.md` and `docs/migration/app-adoption.md` |

---

## 6. Sequencing and dependencies

```mermaid
flowchart LR
  D[Decisions D1–D5] --> A0[A0 Prism foundations]
  A0 --> B0[B0 App foundations]
  A0 --> A1[A1 Missing components]
  A1 --> B1[B1 Adapter layer]
  B0 --> B1
  A1 --> A2[A2 Missing pages]
  B1 --> B2[B2 Shared chrome]
  A2 --> B3[B3 Screen migration]
  B2 --> B3
  B3 --> B4[B4 Guardrails and cleanup]
  A2 --> A3[A3 Docs]
```

- **Critical path:** D1 → A0.3 (publish) → B0.1 (install). Nothing in Track B starts before the
  package can be installed.
- **Parallel from day one:** A0.1 token reconciliation, A1 components, and A2 prototypes that only
  use existing components (A2.4–A2.9).
- **Gated by D2:** A2.1 Workboard final design, B0.5, B2.3, and B3 step 11.
- **Release cadence:** Prism ships a minor release per completed A1/A2 batch. The app upgrades
  through B4.4 PRs. Breaking changes follow `docs/migration` (one minor of deprecation).

---

## 7. Definition of done

**A Prism component** is done when it meets `docs/component-contract.md`, has a test (axe,
keyboard, ref/className passthrough) and a story, appears in `docs/components.md`,
`npm run verify` passes, and a changeset is recorded.

**A Prism page** is done when it is reachable from `routes.ts` and the catalog, has a
`docs/product/pages` entry with purpose, entry points, states and behaviour rules,
follows P1–P10, and `npm run verify:product` passes.

**An app area** is done when:
- it imports UI only from `components/ui` (Prism-backed) or `@scalartech/design-system`
- it has no raw hex and no direct `@mui/material` imports
- no table paginates
- Playwright tests pass with updated page objects
- visual diffs against the B0.6 baseline are reviewed and approved by design

**The whole plan** is done when every row of the gap audit is closed or explicitly marked out
of scope, and `prismDesignTokens.ts`, `palette.ts` and the MUI overrides are deleted.

---

## 8. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Prism's global CSS restyles MUI markup | Visual regressions app-wide on B0.2 | A0.4 scopes `base.css`; B0.6 baseline catches leaks |
| Token reconciliation changes colours users know (pink, link, disabled text) | Design sign-off delays | Do A0.1 first, with one design review covering every change |
| Two styling systems (Emotion + Prism CSS) during migration | Bundle size, specificity fights | Prism classes are `.scalar-*` only. Track size with `size-limit`. Migrate whole areas, not single widgets |
| Workboard dark mode (D2) unresolved | Blocks Workboard migration | Schedule Workboard last; decide D2 in week 1 |
| Missing Figma frames for new pages | Prism's "Figma is the source" rule bends | `prototypes/` folder per D3, with a ticket to backfill frames |
| Spreadsheet styling depends on MUI internals | Cap Table, Valuations and Waterfall regressions | Restyle through tokens only; leave engine behaviour alone |
| React 19 / Storybook 8 vs 10 mismatch | Stories or refs break in the app | A0.5 matrix; app keeps its own Storybook and imports Prism components as-is |

---

## 9. Ticket backlog

Sizes: **S** ≤ 2 days · **M** ≤ 1 week · **L** ≤ 2 weeks · **XL** split before starting.

| Ticket | Repo | Title | Size | Depends on |
|---|---|---|---|---|
| A0.1 | Prism | Reconcile token differences with the app (Figma first) | S | — |
| A0.2 | Prism | Export a semantic token map for MUI consumers | M | A0.1 |
| A0.3 | Prism | Publish the package to GitHub Packages | M | D1, D4 |
| A0.4 | Prism | Scope `base.css` so it is safe beside MUI | S | — |
| A0.5 | Prism | React 19 test matrix | S | — |
| A1.1 | Prism | `GuidedTour` | L | — |
| A1.2 | Prism | `OtpInput` | M | — |
| A1.3 | Prism | `PasswordField` + `PasswordRequirements` | M | — |
| A1.4 | Prism | `AuthLayout` template | M | — |
| A1.5 | Prism | `SelectionList` / `FirmSelector` | M | — |
| A1.6 | Prism | `FileViewer` | L | — |
| A1.7–A1.10 | Prism | `JsonView`, `EffortSelector`, `AISuggestionChip`, `UnsavedChangesGuard` | S each | — |
| A1.11–A1.13 | Prism | Extend `DirectoryGroup`, `ProductTile`, `DateMenu` | S each | — |
| A2.1a–d | Prism | Workboard: table + views · Overview/Information/Operations · Settings/Subscription/Account · Assignment rules/User groups/Calendar | L each | D2 (final) |
| A2.2 | Prism | Auth flows | L | A1.2–A1.5 |
| A2.3 | Prism | Five valuation approaches + promote four prototypes | L | — |
| A2.4 | Prism | Fund Investments | M | — |
| A2.5 | Prism | Performance Metrics | M | — |
| A2.6 | Prism | Active Sessions | S | — |
| A2.7 | Prism | Daily NAV setup wizard | M | — |
| A2.8 | Prism | Common Company Profiles | M | — |
| A2.9 | Prism | Request portal delegation | S | — |
| A2.10 | Prism | Document generation jobs | M | — |
| A2.11 | Prism | Merge `feat/company-documents-requests` | — | — |
| A3.1–A3.3 | Prism | Adoption guide, AI-GUIDE and product docs | S each | A1, A2 |
| B0.1 | app | Install `@scalartech/design-system` | S | A0.3 |
| B0.2 | app | Load stylesheet and `ScalarProvider` | S | B0.1, A0.4 |
| B0.3 | app | Build the MUI theme from Prism tokens | M | A0.2, B0.6 |
| B0.4 | app | Delete `prismDesignTokens.ts`, move importers to semantic tokens | M | B0.3 |
| B0.5 | app | Apply the Workboard theme decision | S–M | D2 |
| B0.6 | app | Playwright visual baseline | S | — |
| B1.1–B1.15 | app | Adapter layer, one PR per row | S–L | B0.2, A1 as needed |
| B2.1 | app | `FirmBaseLayout` on `PageTemplate` | L | B1.9, B1.10 |
| B2.2 | app | `AuthLayout` on Prism | M | A1.4 |
| B2.3 | app | Workboard layout on `PageTemplate` | L | D2 |
| B3.1–B3.12 | app | Screen migration epics in the order of §5 B3 | M–XL | B2, matching A2 |
| B4.1–B4.5 | app | Guardrails, cleanup, AGENTS.md | S each | B3 per area |
