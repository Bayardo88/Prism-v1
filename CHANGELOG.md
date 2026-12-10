# Changelog

## Unreleased
- **Only the new table styles ship (R20).** `npm run lint:tables` now fails on a bare `DataGrid` (or one that is both `entry` and `reading`) in product and example code. The sixteen remaining
  bare grids are converted: Catalog, Documents list, User Management, Comp Groups (2), Audit Logs, Daily NAV Companies, SCIM, Company Overview v2 (2), Company Valuations v2 (2 more),
  Report Composer, the Sheets panel and the standalone PageTemplate example are `reading`; the standalone Cap Table and Waterfall examples are `entry`. Their `tone="subtle"` headers are gone
  (a `reading` grid keeps the navy `ColumnHeader`). AI-GUIDE R20.
- **Missing cells (AI-GUIDE R19).** `GridValueCell`, `InCellControl` and `EditCell` take `missing` / `missingLabel`: a dashed brand outline on a faint tint, announced as "Required". Every new row or column (Cash Flow Ledger, Fund Ownership, Cap Table, Breakpoints, Backsolve) now marks the exact cells the user still has to fill in, alongside the row/column ring.
- **Daily NAV groups its columns with the header's top rule.** `PortfolioGrid groupByMark` replaces the group-header row with `ColumnHeader mark` (blue, `series-1`, positive, warning, one per group) plus a leading `label` tag, in Reading Data Style. `ColumnHeader mark` gains `'series-1'`.
- **Data Entry Style (Figma `iHCcSaa9lsv28sgypCFUbM`, page *Data Entry Style*).** New Storybook group *Data / Data Entry Style* (five stories: Valuation Summary, Public Comps,
  Cash Flow Ledger, Income Statement, Cap Table) built from `DataGrid`, `ColumnHeader tone="subtle"`, `RowLabelCell`, `GridValueCell` and `InCellControl`. The product's
  Summary, Backsolve, Conclusions, Cap Table, Fund Ownership, Breakpoints, Cash Flow Ledger, Financials and Waterfall grids now head with `ColumnHeader tone="subtle"`, the light band the
  frames draw (R16 holds: still the one `ColumnHeader`). `InCellControl type="select"` shows a chosen value in sentence case; only the empty "Select option" prompt stays uppercase.
- **Workboard onboarding email is the workboard-v2 "Draft Onboarding Email" modal (`37:602`).** Contact select and, as in the request portal's builder, a Template
  select with the requests grouped and numbered by category on the left; on the right the AI chip "Draft Onboarding Email" runs the request portal's AI step (`AiOutline`, "Scalar AI is
  writing the email…") and shows the Suggested email preview with Proofread / Rewrite / Concise / Friendly / Professional chips. Copy Email and
  Send Email stay off until drafted. `Modal` gains `textClose` (48px header, "Close" text button, as Figma Workboard/Modal Header) and a test.
- **Valuation modal matches workboard-v2 `16:1888`.** The dialog is now 1308 × 797 (16px ground, 12px between
  cards, 334px top card, 419px panels): 40px next-step button with Status chip and Close at the top right, the
  folder / onboarding row, 80px people cards (the lead card is Brand Subtle with a 2px Brand edge), 180 × 60
  figure tiles, a 300 × 204 Deal card and the three panels. New opt-in `compact` on `AssigneeCard` ("Edit" text
  button, no role glyph), `NoteCard` ("Delete") and `DealCard` ("Edit"; on Positive Subtle as drawn, see known
  gap 14), plus `AssigneeCard` `action`. Inside the modal `Button` `m` is the 40px action (Space/S padding) and
  `xs` the 20px text button, an outlined one drawn as an inset ring (known gap 17). New story
  *Workboard/Valuation Dialog v2* and tests.
- **`ActionsPanel` (Workboard).** The Valuation modal's Actions dropdown, built from the workboard-v2 frame
  `38:10496`: the step checklist with its progress bar (Completed / Remaining, skipped steps struck through),
  recurrent actions, switches and the footer buttons, 380px on the Overlay elevation. Rows are the frame's
  measurements (Step 30px, Recurrent and Switch rows 36px, Section 18px, buttons 20px); the 44px targets are
  invisible overlays so they never grow a row. New story *Workboard/Actions Panel* and a test. See known gap 17.
- **`Modal` closes on a click outside the dialog.** The full-screen layer that holds the dialog sat above the
  scrim, so the scrim's dismiss never fired. Press and release must both land outside the dialog;
  `dismissOnScrimClick={false}` still turns it off.
- **Focus ring for new rows and columns (Data Entry Style).** `Row` and `ColumnHeader` take `pending`: `DataGrid` draws a brand-blue outline around the row, or around the whole column from its
  header to the last row, which traces itself in around the perimeter (650ms), rests with a faint tint and halo, and erases itself in the same direction (400ms) when `pending` ends — the task is done. Pure CSS
  and SVG, no animation dependency: durations are `--duration-moderate` multiples and `prefers-reduced-motion` gets a fade. Wired into Cap Table (a new security is pending until it has a name and a type)
  Breakpoints (the column whose end value an added breakpoint needs, until it is entered), Cash Flow Ledger (a new transaction until its date, amount, owner, entity and security are in), Fund Ownership (a new position until its security, fund, date, capital and shares are in; its header is now a regular band `ColumnHeader` holding the security picker, no longer a white cell) and Backsolve (a new allocation method until its weight is above 0; a new target security until it has a security and shares). New Storybook story *Data / Data Entry Style / Focus Ring*. AI-GUIDE R19.
- **Reading Data Style (`DataGrid reading`).** New opt-in `reading` prop on `DataGrid`, implementing the Figma *reading data styles* page (`iHCcSaa9lsv28sgypCFUbM`): the read-only twin of
  `entry` with the same 40px header, 26px rows, 12px Light text and 4 / 8 padding in a reading palette — `Background/On Brand` header with `Text/On Brand Subtle` labels
  (left-aligned over right-aligned values), a Subtle zebra across the whole row, `Text/Secondary` values, `Text/Disabled` dashes, no rules. Group rows are one `Stroke/Grid Rule` band with
  an uppercase Overline label; child labels are 10px Regular and totals 10px Semi Bold; a cell holding a 20px chip keeps the 26px row. Applied to Summaries, Schedule of Investments,
  Daily NAV and Firm Valuations (`PortfolioGrid`), Summary Holdings and the Valuations overview version table. New Storybook group *Data / Reading Style* (2 stories). AI-GUIDE R18, known gap 19. The `entry` / `reading` grid is rounded at its top corners itself, so the first header keeps its curve while the columns scroll under the pinned one;
  in Intelligence Summaries the Valuation Status column now follows All Funds. Summaries and Firm Valuations no longer end with an "Add Column" header: the action is a Small Secondary
  button (`ToolbarAddColumn`) in the Tertiary Menu after the currency selector. Under `reading`, Firm Valuations' Process Management chips follow the frame (126:68231): the chips
  fill the cell edge to edge and share it equally, each a 22px Radius/XS tint with a 10px glyph and a Regular 12px count.
- **Data Entry Style (`DataGrid entry`).** New opt-in `entry` prop on `DataGrid`, implementing the tables on the Figma *Data Entry Style* page
  (`iHCcSaa9lsv28sgypCFUbM`): 40px header band on `bg.disabled` with Heading/XS bold labels, 26px rows with no rules or zebra, 12px Light cell text,
  Subtle bands across the whole row when its label is highlighted (total, subtotal, group header), a 2px Stroke/Grid Rule pinned divider that starts under
  the header, 12px Regular `InCellControl`s and inline editors, and no period rule in the body. `ColumnHeader` `mark` now takes `'positive'` (NTM) and
  `'warning'` (LTM) next to the Brand-blue mark that groups projection columns; their blue label tag leads the title. `InCellControl type="select"`
  shows a chosen value in sentence case and only the empty prompt stays uppercase. New Storybook group *Data / Data Entry Style* (five stories).
  Applied to the product's Valuations (Summary, Backsolve, Conclusions, External Valuation, Specified Share Value, Public / Transaction Comps), Cap Table, Financials (Income
  Statement, Balance Sheet, KPIs) and Waterfall grids. Backsolve is rebuilt to its frame (Add in the group row and Security header, a Show Market Adjustment switch in
  Tier 3, a Market Adjustment table); External Valuation and Specified Share Value save from the Tertiary Menu Save; KPIs add rows from the table header's Add.
  AI-GUIDE R17, known gaps 16 and 18.
- **In-cell controls are clear and centred wherever they sit.** `InCellControl` (select, date, currency) is
  transparent at rest, so the row's zebra and hover show through; hover, open and error still paint. Its cell
  now fills a flex wrapper (such as the product's popover `Anchor`), so the trigger spans the row height and
  its value is vertically centred. Before, only a control directly inside `.scalar-row` went clear, and a
  wrapped one showed a white band at the top of the row (Cap Table, Fund Ownership, Cash Flow Ledger,
  Waterfalls, Backsolve).
- **AI outline is now a moving comet that leaves the surface alone.** `AiOutline` draws a 3px ring on its own
  `::before` layer over the host's edge (the border-beam technique), so a card keeps its own background and
  border while AI works. While `active` a short comet of the AI gradient orbits the edge every 3s, with a matching glow just outside the edge; `active={false}`
  and reduced motion show the full ring still. `--ai-outline-fill` is gone: set the host's own `background`.
  The glow is the comet blurred outward and masked to a `space.m` band outside the host, so it never tints the
  fill; it is a deliberate exception to "no glow beyond the elevation ladder" (R9), asked for by design. On the bell
  it is tighter and stronger so it reads on navy, and it replaces the bell's extended hit area while working (the
  32px bell is still a full target). The Figma **AI Outline** component (`1753:95`) still shows
  the 2px stroke.
- **`Notification` `working`.** The bell wears the orbiting AI outline while AI runs a job the user will be told
  about, and its name gains `workingLabel` ("AI working"). The classes go on the button itself, so focus survives
  the job ending. `AppFrame` takes it as `GlobalMenuOverrides.aiWorking`; the Notifications Center prototype turns
  it on while its AI job runs. Story *Header › Controls › Notification AI Working*.
- **AI tool opens into a prompt field.** Clicking `AITool` now switches it to the Figma `State=AI-Input-Field`
  (466:3115): a white field with a subtle rule, the purple AI mark, "How can I help you?" and a "Press ↵" submit
  chip. The field takes focus, so the user can type straight away; Enter or the chip submits (`onSubmit`).
  Clicking the AI mark, or Escape, closes it and returns focus to the trigger; the typed prompt is kept. New
  `defaultState` / `onStateChange` (pass `state` to control it), `closeLabel`; the placeholder default is now
  "How can I help you?". Every toolbar `ToolbarAi` in the product gets it. Story *Header › Controls › AI Tool Expand*.
- **Currency Selector across the platform.** Every toolbar chip in the product is now the live `ToolbarCurrency`
  (code → world-currency list, unit → Hundreds/Thousands/Millions cycle), and one choice holds on every screen.
  Tables and charts follow it through `useMoney(recorded)` in `shell/displayUnit.ts`. Covered: Financials,
  Summary Holdings, Cap Table and Fund Ownership, Valuation Summary, Conclusions and the header figures,
  Intelligence Summaries (with the Invested Capital chart), Firm Valuations, Waterfalls and the company
  Waterfall, and the Valuations v2, Approach and Company Overview v2 prototypes.
  - **Units:** until a unit is picked, each screen shows its recorded unit (Waterfalls in Millions, the rest in
    Thousands), so the default views are unchanged.
  - **What converts:** per-share prices change currency only. FX rates, percentages, multiples and share counts
    never change. A Waterfall's own reporting-currency columns rescale but keep their currency.
  - **Editing:** money edit cells are read-only while figures are rescaled.
  - **Unchanged:** the per-company currency chips in Schedule of Investments still show each company's own
    cap-table currency.
- **Currency Selector picks a currency.** With `currencies` (e.g. the new `WORLD_CURRENCIES`, 30 major currencies),
  the currency code is its own button that opens a searchable list under the chip; picking one reports it through
  `onCurrencyChange` and the unit label takes its symbol (`currencySymbol`). Works alongside the unit cycle. Story
  *Header › Controls › Currency Picker*. On Financials the grids re-express every dollar figure in the picked
  currency at **illustrative** rates (`ILLUSTRATIVE_FX_PER_USD` in `domain/illustrative-calcs.ts`); the list footer
  says they are illustrative, and no rate is shown beside the chip. FX stays an open question (P1): display
  only, nothing is converted or recorded.
- **Currency Selector cycles the display unit.** `CurrencySelector` takes `unit` / `defaultUnit` / `onUnitChange`
  (and `symbol`): each click steps Hundreds → Thousands → Millions → Hundreds, its name says which unit a click
  moves to, and the change is announced. New helpers `CURRENCY_DISPLAY_UNITS`, `nextCurrencyDisplayUnit`,
  `convertCurrencyDisplayUnit` and `formatCurrencyDisplayUnit`. Story *Header › Controls › Currency Unit Cycle*.
  On Financials (Income Statement, Balance Sheet, KPIs) the chip now cycles and every dollar figure in the grids
  rescales from its recorded Thousands; percentages and labels don't change. The unit is kept across the
  Financials tabs (`shell/displayUnit.ts`). Display only: the recorded figures never change.
- **Add Projection Year moves to the Tertiary Menu.** On Financials (Income Statement, Balance Sheet, KPIs) the
  "+ Add Projection Year ▾" split button now sits in the Tier 3 toolbar between the filter icon and Save, instead of
  a footer bar; its menu (Add Historical Year) drops down, and it uses `SplitButton size="xs"` so it matches Save.
- **SplitButton matches Button's variants.** `variant` adds `tertiary`, `tone` adds `warning` and `negative`, and
  `size` takes `xs` · `s` · `m` · `l` (24 · 32 · 40 · 48px), with Button's hover, pressed and disabled treatment.
  Its types are now `ButtonVariant` / `ButtonTone` / `ButtonSize`. The default (primary · main · m) is unchanged.
  New stories *Menus › Actions › Split Tertiary / Warning / Negative / Small / Extra Small / Large / All Variants*.
  The Figma Split Button set (`1591:366`, page 20 · Menus & Actions) now carries the same matrix: 192 variants,
  Style × Size (XS · S · M · L) × Tone × State, every fill, stroke, padding and height bound to v1.1 tokens.
- **Portfolio grids scroll again.** `PortfolioGrid` looked for its scroller with `[role=grid]`, but `DataGrid` renders
  `role="table"`, so its sideways scroll silently did nothing: Daily NAV › Public comps opened at the far left, the
  Summaries "Scrolled" states and Firm Valuations' scroll-to-end didn't scroll, and the "+ N columns" rails
  neither counted nor paged. It now finds the table.
- **Pinned table header on single-table pages.** When a page body holds exactly one visible table taller than the room
  left, the shell (`usePinnedTableHead`, wired in `AppFrame`) bounds it to the remaining height, so its rows scroll
  under its `ColumnHeader` row, which stays under the navigation tiers. Sideways scroll and pinned first columns keep
  working. Pages with two or more tables, and tables that already fit, are left alone. Applies today to Firm
  Valuations, Intelligence Summaries, Daily NAV and Firm Settings › Daily NAV Companies. Documented in the navigation
  spec §3, `page-template.md` and AI-GUIDE R15; new *Core › PageTemplate › Single Table Pinned Header* story.
- **Sticky navigation tiers.** `AppFrame` is now exactly one viewport tall and the document no longer scrolls: the
  Primary Menu, company header + Secondary Menu and Tertiary Menu stay pinned at the top while each screen's body
  `<main>` scrolls under them (the Workspace dock stays at the foot). `CompanyLayout`, `PageBody` and the screens with
  their own `<main>` use the new `scrollBody` style. Documented in the navigation spec §1/§3 and `page-template.md`;
  new *Core › PageTemplate › Scrolling Body* story.
- **No gutter before LTM / NTM.** Income Statement, Performance Metrics, Balance Sheet and KPIs no longer leave a
  blank track between the last projection and the trailing LTM / NTM (or As Of) columns: `FinancialGrid` drops its
  gutter slot. The rule is in AI-GUIDE R16 and the new *Data › GridPatterns › Statement Trailing Periods* story.
- **One column header for every table (R16).** Every product grid's head is now `ColumnHeader`, the header in the
  Storybook *Data › Table* stories: Firm Valuations and the Intelligence portfolio grids, Summary & Financials,
  Cap Table, Fund Ownership, Breakpoints, Cash Flow Ledger, the company Valuations tabs (Summary, Conclusions,
  Backsolve, weighting panel), Comp Groups, the Sheets panel and the approach / report-composer prototypes. Sorting
  keeps its three-step cycle through `onSortChange`; the Fund filter moved to the header's `actions`; the decorative
  drag handle is gone. The trailing add-column header is the new product `AddColumn` (`ColumnHeader
  kind="action-button"` + a `ButtonIcon`). `npm run lint:tables` now also fails on `GridColumnHeader` /
  `AddColumnHeader` in product or example code (the Gallery showcase excepted); both stay in the library for Figma
  parity. Figma frames still draw the Grid Column Header, so the coded grids now differ from them in the header row.
- **Product logic in the prototype (AI-GUIDE §11, P1–P10).** `docs/product/domain-logic.md` is the domain contract,
  condensed from the 2025 training guide (kept as reference in `docs/product/training-notes-2025/`). `apps/product`
  gains a domain layer (`src/domain/`): one valuation context per company (measurement, versions, breakpoint mode,
  auditor view), the market date held apart from the measurement date, Financials / Cap Table / Valuation versions with
  Save as New Version, and Cap Table ↔ Fund Ownership pairing. A version or date switch remounts the page from the new
  version. Workflow status is shared with the firm pages, so Publish shows up there. Placeholder `$0`s now read "—",
  "Not calculated" or "Draft". The validation is real: weights total 100%, custom breakpoints ascend, and transaction
  dates fall on or before the measurement. Every editor has a save state and the unsaved-changes guard. Calibrated
  approaches are left out of the summary. The new flows have no Figma frames, so they ship as prototypes: approach tabs,
  rollover, bulk market-date update, Excel export, respondent portal and the 409A composer. New checks run in
  `verify:product`: `npm run test:product` (domain unit tests) and `npm run lint:product-logic` (placeholder zeros and
  market date fed from the as-of date). `scripts/serve.mjs` takes a `PORT`.
- **No table shows pagination (R15).** `DataGrid` and `Table` render every row and nothing pages them. Removed the
  `Pagination` bars from Daily NAV, Summaries, Firm Valuations, Daily NAV Companies, SCIM Revoked Tokens and the Cap Table
  example; those grids now list every row (Global Search's `?hl=` no longer pages to the row, it only scrolls to it).
  New `npm run lint:tables` (in `verify` and `verify:product`) fails on any `Pagination` / `PageItem` in product or
  example code; the Playground showcase is the one exception. `Pagination` stays in the library for non-table use.
  Documented in AI-GUIDE R15, CLAUDE.md, the Prism Table spec, `docs/components.md` and the page docs.
- **AI gradient tokens** — `--color-gradient-ai-{violet|blue|teal|pink}` (`color.gradient.ai.*`), Light + Dark, the AI fill
  plus the teal and pink (and blue) of Global Search, as their own tokens, not PRISM (R11). In the contrast gate at 3:1 on
  page and surface. In Figma as *Semantic: Color › Gradient/AI/\** (published 2026-10-23; known gap 15).
- **`AiOutline`** — a 2px outline in the AI gradient whose colours orbit it every 6s while AI works (`active`), following
  the corners with no seam (`@property` angle on a conic gradient); still when inactive or under reduced motion. `asChild`
  puts it on your own element. Story *Feedback › AiOutline* checks the motion in the browser; guide `docs/ai-outline.md`
  and Storybook page *Feedback › AiOutline spec*. Figma: **AI Outline** (components file, page 24), plus the proposed
  **Notification Item** and **Notification Panel** (page 25) behind the Notifications Center prototype.
- **`Toast` dismiss button** — the × now takes the toast's ink (`--toast-ink`) instead of the main tone's brand ink, which
  was 1:1 on the brand (info) fill and about 1.1:1 on an AI fill (R3). Hover and press darken the fill (`overlay.subtle`). New story
  *Toast (dismissible)* checks the computed colour in the browser, because axe's contrast rule skips icon-only controls.
- **Deal tokens** — `--color-deal-{background|text|subtle|subtle-text|control}` (`color.deal.*`), Light + Dark, aliasing the Teal
  scale (Figma "Accent"), in the contrast gate. Added to the tokens file as *Semantic: Color › Deal/\** (known gap 14).
- **Workboard Valuation modal** — `ValuationModal`, `ValuationSummary`, `ValuationPanel`, `FigureList`, `StepAssignMenu`,
  `StatusTrigger`, `AssigneeCard`, `AssigneeAvatars`, `NoteCard`, `NoteComposer`, from the workboard Figma "Assign users form
  Modal" (532:16434). `DealCard` gains `tone="deal"` and `contractAction`; `SegmentedControl` gains `variant="outline"`, `count`
  and `fullWidth`; `RichTextToolbar` gains `formats` and a Numbered list; `Modal` gains `size="2xl"` (1308px). The small
  checkbox box now uses Radius/XS, as Figma CheckboxItem S does.
- **Documentation** — AI-GUIDE (§5 intents, §7 Modal 2xl, SegmentedControl outline, RichTextToolbar formats),
  `docs/components.md` (Workboard 20, with Figma nodes), README / ONBOARDING (counts, Storybook, adding a new
  token), known gap 14 (Deal published; frames pending) and a Storybook page, *Workboard › Valuation Modal spec*.
- **Storybook MDX tables** — `remark-gfm` (dev dependency) is now wired into `@storybook/addon-docs`, so pipe tables in
  the MDX spec pages render; the *Prism Table spec* page's tables were showing as raw text.
- `StepAssignMenu`'s assign button names itself from its content, so the visible initials are part of its name
  (WCAG 2.5.3); controls inside an inverse `AssigneeCard` take Text/Inverse.
- **Workflow tone tokens** — `--color-workflow-{blue|pink|cyan|orange}-{background|text|stroke|solid|on-solid}` (`color.workflow.*`),
  Light + Dark, in the contrast gate. `WorkflowTone` gains `blue | pink | cyan | orange`. Code-first from the workboard-v2 proposed
  collection, pending the Scalar tokens library (known gap 13).
- **Workboard components** — `ActionPill`, `ActionTag`, `DueDatePill`, `StepMenu` (+ sections), and now `DealCard`, `ColorPicker`,
  `WorkCalendar` + `CalendarTaskCard`, `WorkTimeline` and `PeriodToolbar`: prop-driven ports of the Workboard prototype, each with
  tests and stories under Storybook › Workboard.
- **`Cell`** — only total / sub-total cells keep the grey outline; an error cell shows its red ring only while selected; draft has none.
- **`Table`** — the one Prism table for the whole platform (Valuations, Waterfalls, Financials, Cap Table, Companies, Reports, Workboard):
  a `role="grid"` with a data contract (`TableProps`), a derived selection model drawn as one perimeter overlay, content-minimum column
  resizing with persistence, formula mode with an fx bar, spreadsheet keyboard and inline editing. Pure logic lives in
  `table/tableModel.ts`. `Cell` gains `hover` / `pressed` states; `RowHeader` gains `selected`; `ColumnHeader` gains `selected` / `active`.
  `DataGrid` is unchanged and remains the static `role="table"`. Spec: Storybook → Data/Table/Prism Table spec.
- Accessibility and API-consistency remediation from the 2026-10-06 code audit: shared primitives (`Slot`/`asChild`, `useOverlay`,
  `useRovingFocus`, `useFieldIds`), keyboard models for menus, tabs, grids, trees, date picker and overlays, `ref`/native-prop
  forwarding across the component set, tests, CI and linting. See `docs/component-contract.md`.

## 1.1.0
- Initial v1.1 token and component layer.
