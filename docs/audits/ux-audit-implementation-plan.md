# UX audit: implementation plan

Source: `docs/audits/ux-audit-internal-pages.pdf` (v2, verified against code). IDs below (G1, DC7 …) match the PDF.
Nothing here is built yet. This is the order of work, the files, and what "done" means.

## Ground rules

- **Figma first where a design decision changes.** `apps/product` is transcribed from Figma (CLAUDE.md rule 1). Items marked **[Figma]** need a design change and sign-off before code. Items marked **[Code]** are bugs or wiring and can start now.
- **Build with the `scalar-forge` skill** for anything in `apps/product`. Every phase ends with `npm run verify:product`, and `npm run verify` when `src/` changes.
- **One PR per phase**, small enough to review. Each PR re-checks its own findings against the screenshots.
- **Reuse, don't invent.** `useEditor` (with its dirty guard), `ConfirmationDialog`, `DatePicker`, `DataGrid entry`, `Switch`, `TagInput` and `RepeatableRow` already exist.

## Decisions needed before Phase 1 ends

| # | Question | Blocks |
|---|---|---|
| D1 | Date format for every user: MM/DD/YYYY, or a firm locale later? | G2, AL2 |
| D2 | Approve tab regrouping (Security, Daily NAV, Features) and rename "Settings" | G8 |
| D3 | Which value is right for the demo firm: Require 2FA on or off? | ST1 |
| D4 | SFTP default port (22?) and token display rules, from engineering | DN1, SC1 |
| D5 | Is the Account email field editable? | AC2 |
| D6 | Who updates Figma for [Figma] items? | Phases 3 to 5 |

## Phase 0: quick wins [Code], about half a day, one PR

| ID | Change | File |
|---|---|---|
| G3 | Remove the literal `*` from `label="Metadata URL *"` and `label="Country *"`; `required` already draws it | `SingleSignOn.tsx`, `FirmProfile.tsx` |
| CG3, SC5 | Drop `numeric` from text `ColumnHeader`s (Symbol, Capital IQ ID, token timestamps) | `CompGroups.tsx`, `Scim.tsx` |
| ST1 | Drive "Require 2FA" and the Account switch from one firm fixture (pending D3) | `FeatureSettings.tsx`, `TwoFactor.tsx`, `data/fixtures` |
| DC5 | Give the row "Set" button an accessible name that includes the company | `DailyNavCompanies.tsx` |
| DN5 | Visible label on recipient email inputs | `DailyNavSettings.tsx` |

Done when: no double asterisk, text columns left-aligned, both 2FA surfaces agree, axe tests pass.

## Phase 1: Save and dirty state (G1, DC7) [Code], about 2 days

1. Give `FirmSettingsFrame` a `useEditor`-backed contract: `dirty`, `onSave`, and the dirty guard so tab changes prompt when edits exist. Remove the always-enabled Save.
2. Wire each Firm Settings tab to it (profile, SSO, SCIM, Daily NAV Settings, Scalar AI, Settings). Replace the ad hoc `dirty` in `DailyNavSettings.tsx` and in `UserManagement.tsx`.
3. **DC7:** `DailyNavCompanies.tsx` stores the enabled map and threshold values in the editor, enables Save when dirty, saves through the repository (`useBackendQuery`, P6), and shows a conflict rather than overwriting.
4. Comp Groups Save follows the same rule.
5. Remove the redundant inline "No changes to save." where the disabled Save already says it.

Done when: Save is disabled until a real edit, enabled after one, edits survive a failed save, leaving a dirty tab prompts, and a test per tab covers it.

## Phase 2: Dates and the Audit Logs filters (G2, AL2, AL3) [Code, D1], about 2 days

1. Add one `formatDate` and one `formatDateTime` in `apps/product/src/domain` (exported from `domain/index.ts`). Replace hard-coded strings in fixtures (`NAV_DAY`, `lastLogin` vs `lastLoginLong`, token timestamps, version range).
2. Replace native `type="date"` inputs in `AuditLogs.tsx` with the DS `DatePicker` (MM/DD/YYYY, end not before start, presets).
3. Wire the Audit Logs filters to the data (business unit, dates, product); Refresh applies them. Replace "Viewing N logs in total" with "Showing X of N". Add loading and empty states.
4. `TimeField` in Daily NAV: confirm it is not the native locale input; if it is, use the DS time picker.

Done when: no dd/mm/aaaa anywhere, one formatter used by every screen, filters change the rows, lint:product-logic passes.

## Phase 3: Safeguards (G5, SSO1, SC1, AI1, TF1) [Code + Figma], about 3 days

| ID | Change |
|---|---|
| G5 | `ConfirmationDialog` for Delete group, Rotate token, Revoke token. Undo toast for removing a mapping or recipient. |
| SSO1 | Helper text on Enforced SSO and JIT; confirm dialog when enabling Enforced SSO; Test connection action [Figma] |
| SC1 | Show the full token once at creation; prefix only afterwards; Generate hidden while a token is active [D4, Figma] |
| AI1 | Rename to "Allow external AI apps to connect (MCP)", add helper text and a link to Account, Connected Apps; confirm on enable [Figma] |
| TF1 | Backup codes hidden by default with Show codes; auto-hide [Figma] |
| SSO2 | Validate action and inline status for the metadata URL |

Done when: every destructive or security-changing action either confirms or can be undone, and each has a test for cancel and confirm.

## Phase 4: Daily NAV Companies grid (DC1 to DC6) [Figma + Code], about 4 days

1. **DC1:** switch to `DataGrid entry` with `ColumnHeader tone="subtle"` (R17, R19 for new rows). Fix row height so inputs fit; opaque sticky header.
2. **DC2:** inherited values render as muted "1% (default)"; overrides render normal with a reset control; disabled rows show a dash.
3. **DC3:** toolbar with search, Enabled filter, bulk enable, bulk set thresholds, and "N of 200 enabled". Bound with `maxHeight`, no pagination (R15). Sticky Company column.
4. **DC4:** grouped headers (Capital IQ, Secondary × 1d, 5d, Since valuation) with tooltips.
5. **DC5, DC6:** show Linked or Set per row; order Company, Enabled, NAV day.

Done when: the grid passes `npm run lint:tables`, keyboard navigation works across cells, and 200 rows scroll smoothly.

## Phase 5: Layout and structure (G6 to G9, UM, AL4, CG, FP) [Figma + Code], about 5 days

| Area | Change |
|---|---|
| G8, AL4 | `PageTemplate` with a real title on Audit Logs; rename "User Management Detail View"; regroup Firm Settings tabs (D2); stronger selected-tab state |
| UM1, UM2, UM3 | List left, detail right headed "Permissions for {name}", Save in the detail header; search and select-all in the matrix; Invite user primary |
| AL1 | Readable diff for Details ("EBITDA $0 → $3,500,000"), raw JSON kept in the modal |
| G9 | Replace percentage widths (`35%`, `30%`, `50%`) with `size.*` tokens and a form max-width |
| CG1, CG2 | Remove-company action with Undo; replace the FAB with a header split button |
| FP1, FP2 | State select driven by country; phone formatting; ImageCropField only after upload, with guidance |
| G6 | Settle the heading ladder per page with `Typography` variants |

Done when: each screen matches its updated Figma frame and passes axe, keyboard and token lint.

## Phase 6: Copy, consistency and polish (G7, DN, SC, AI2, ST2, AC, TF) [Code], about 2 days

Switch vs checkbox rule (G7, SC3), helper text for every security setting, DN1 port and key field (D4), DN2 shortened copy, DN3 disabled reason on Apply, AC1 Display section, AC3 empty-state link, TF3 text status, AI2 level descriptions. Finish with `/impeccable polish`, then re-run the audit.

## Not scheduled (cannot verify from the repo)

- **G10** top-nav contrast and **G11** "Ctrl+K on Windows": run a contrast and DOM check on the rendered app first; add a task only if it fails.

## Sequencing and size

```
Phase 0 → Phase 1 → Phase 2 ─┬→ Phase 3
                              └→ Phase 4 → Phase 5 → Phase 6
```

Phases 3 and 4 touch different files and can run in parallel. Rough total: 18 to 20 working days for one developer, about half if 3 and 4 are split. Figma changes (D6) are the main schedule risk.

## Verification per phase

`npm run verify:product`, plus `npm run verify` if `src/` changed; screenshot the screen against its Figma frame; re-score the phase's findings against the audit PDF; record anything deferred in `docs/known-gaps.md`.
