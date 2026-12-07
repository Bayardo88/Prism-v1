# Implementation plan: stakeholder feedback on Requests, Documents and the Request Portal

**Status:** Draft for review · **Date:** 2026-11-10
**Branch:** `feat/company-documents-requests` · **Scope:** `apps/product` (plus one fix in the design-system stylesheet)
**Input:** seven annotated screenshots of the deployed prototype (`scalar-company-documents-requests.netlify.app`).

Nothing in this document changes code. It lists what the stakeholders asked for, what the
prototype does today, and what has to change. Feedback items are numbered `F1`–`F17` and
grouped into five work packages (`WP1`–`WP5`).

---

## 1. Feedback extracted from the screenshots

| # | Screen | Feedback (as written) | WP |
|---|---|---|---|
| F1 | Request Portal (recipient) | A selected category filters the list, but nothing shows which one is selected. Highlight it. | 1 |
| F2 | Request Portal, template request | The file row's green "CSV" badge "should use same icons as documents page". | 1 |
| F3 | Request Portal, template request | Remove the sub-text "Board Composition Template · CSV · v1.0 · Issued 09/15/2026". | 1 |
| F4 | Request Portal, upload bar | Remove "Excel, CSV · max 250 MB". Show it only when there is an upload error. | 1 |
| F5 | Firm Documents › Requests | Fund filter, "With pending only", and the request tools (meter, Expand, Status, Select All, Bulk actions, Due date) "all go in the navigation rows". | 2 |
| F6 | Firm Documents › All documents | Select all, search, filter, full screen: "tools should be in tertiary nav row". | 2 |
| F7 | Company › Requests (analyst) | Show "Preview recipient page" even when not in edit mode. | 3 |
| F8 | Company › Requests (analyst) | Requests always have a portal link. Show an icon to copy it. | 3 |
| F9 | Company › Requests (analyst) | Add a Scalar AI button that generates an email (all requests + the link) the analyst can copy and paste. | 3 |
| F10 | Company › Requests (analyst) | When requests already exist, the button says "Edit Requests", not "Info Request". | 3 |
| F11 | Firm Requests (analyst) | Show an "Edit Requests" button in the request tools, after the due date. | 3 |
| F12 | Firm Requests (client / Firm Admin) | Due date is not editable and there is no edit button. | 3 |
| F13 | Firm Requests (client / Firm Admin) | The client view should still show the answers in line on each question. | 3 |
| F14 | Request builder | In Tier 3, show how many new requests were created since the page was last saved. | 4 |
| F15 | Request builder | Replace "Send N requests" with Save options: "Save & Send Email" and "Save (no email)". | 4 |
| F16 | Request builder | Show a request the client already answered: the analyst should see it probably cannot be changed, and can hide it so the client no longer sees it. | 4 |
| F17 | New page | A page nearly the same as the builder, for managing all Templates. A firm page like Comp Groups; a super user can also edit the templates available to all firms. | 5 |

---

## 2. Decisions needed before work starts

1. **F2, which icon.** The Documents page draws files with `FileRow typeIndicator="icon"` (via
   `DocRow`). Recommendation: use that for the template row **and** for uploaded files
   (`FileLine` uses `FileTypeBadge` today), so the portal has one file style.
2. **F6, pin and ⋮.** The nav spec keeps the pin in Tier 2. Recommendation: move Select all,
   search, filter and full screen to Tier 3; leave pin and ⋮ in row 2. Confirm.
3. **F5/F6 vs the nav spec.** `docs/navigation-3-tier-system.md` §6 says Documents and Reports
   hide Tier 3, and that a visible Tier 3 always carries the AI tool. Firm Reports already
   shows a Tier 3 without it. The spec needs an amendment for both pages (see WP2).
4. **F15, "Save (no email)".** Assumed meaning: requests are created and visible in the portal,
   no email goes out. Are recipients still required for this option?
5. **F16, how strict is the lock.** Recommendation: an answered request's wording and response
   type are read-only in the builder, with an "Answered" chip and the answer shown; Delete is
   replaced by "Hide from client". Alternative: editable with a warning. Confirm.
6. **F16, what Hide does to the answer.** Recommendation: the answer is kept, the request leaves
   the client's list and all counts, and the analyst can unhide it.
7. **F17, roles.** The prototype's "View as" has two roles (`analyst`, `client`). A super user
   needs a third value or a separate prototype switch. Recommendation: a switch in
   `PrototypePanel` ("Scalar super user"), so View as stays two-valued.
8. **F17, entry point.** Recommendation: user menu, next to Comp groups, route
   `/admin/request-templates`.

---

## 3. Work packages

### WP1. Request Portal fixes (F1–F4) — small

**F1. Selected category is not highlighted.**
- Cause: `RequestPortal.tsx:457` renders the categories as `SubmenuItem current={…}` inside a
  plain `<nav>`. With no `MenuPanel` around it the item sets `aria-current="page"`
  (`src/components/header/Menus.tsx:62`), but the stylesheet only styles
  `[aria-current='true']` (`src/styles/components.css:1575`). The state is set and never drawn.
- Change: add `.scalar-submenu-item[aria-current='page']` to that rule. This is a design-system
  fix, so it needs a test in the `header` component tests and `npm run verify`.
- Also check the company Requests category list (`Requests.tsx`) and the mobile `Select`; they
  share the pattern.

**F2 + F3. Template file row.**
- Today: `RequestRow.tsx:516`, `<FileRow name={t.fileName} meta={[name, "CSV · v1.0", "Issued …"]} />`.
- Change: drop `meta`; pass `typeIndicator="icon"` (and `layout="inline"` as `DocRow` does).
  If decision 1 is accepted, also swap `FileTypeBadge` in `FileUpload.tsx` `FileLine` for the
  same icon.

**F4. Upload limits text.**
- Today: `UploadBar` in `FileUpload.tsx` shows `requirementsLine(req)` in three places: the
  empty bar (line 278), beside "Add another file" and beside "Replace file" (`reqLine`).
- Change: remove it from all three; keep the accepted list in the picker's `accept`. When an
  upload fails validation (`op.phase === 'failed'`), show the limits with the error. Check how
  the failed state is drawn today in `RequestRow` and add the requirements line there.
- Update the file's header comment, which states the limits are always visible.

### WP2. Tools move to the navigation rows (F5, F6) — small to medium

The pattern exists: `prototypes/reports/Reports.tsx` puts a `TertiaryMenu` under `PageHeader`,
filters as children on the left, tools in `end`.

**F5. Firm Documents › Requests** (`p05-documents/FirmRequests.tsx`)
- Add `<TertiaryMenu label="Request filters and tools" end={w.tools}>` after `PageHeader`.
  Children: the Fund `FilterSelect` and the "With pending only" `Switch`.
- Remove `filters` from the `CompanyListPanel` call and the `role="toolbar"` block in the right
  pane (lines 121–124). The pane keeps the company name and "Open company".
- The tools act on the selected company; the meter already names the counts. Consider adding
  the company name to the toolbar's `aria-label`.
- Rewrite the file's header comment (it says the tools live in the right pane).

**F6. Firm Documents › All documents** (`p05-documents/Documents.tsx`)
- Today: `PageHeader actions={tools}`. Change: `PageHeader` without `actions`, then a
  `TertiaryMenu` with `end={tools}`. Buttons drop to the Tier 3 size (`xs`).
- Update the comment that says no global Documents view has a third nav row.

**Docs:** amend `docs/navigation-3-tier-system.md` §6 (when Tier 3 shows, per-screen table) for
firm Documents, firm Requests and Reports, and record the AI-tool exception or add the tool.

### WP3. Requests toolbars and roles (F7–F13) — medium

**F10 + F11. "Edit Requests".**
- `InfoRequestButton` (`p10-company-documents/shared.tsx`) gets a `hasRequests` prop: label
  "Edit Requests" with an edit icon when true, "Info Request" otherwise.
- `Requests.tsx:434` passes `hasRequests={w.counts.total > 0}`.
- Firm page: append the same button to the Tier 3 `end` for analysts only. Simplest is to move
  the button into `useRequestsWorkspace`'s `tools` (it already knows `sender`), so both pages
  get it from one place.
- "Edit Requests" must open the builder with the existing requests loaded. That is WP4; until
  it lands the button opens today's builder.

**F7 + F8. Preview and copy link.**
- Add to the analyst's tools: the "Preview recipient page" link (same `href` the builder uses,
  `routes.prototypes.requestPortal(`${company.id}-request`)`) and a `ButtonIcon` "Copy portal
  link" that writes the absolute URL to the clipboard and confirms with the existing `notify`
  toast. Show both only when `counts.total > 0`.

**F9. Scalar AI email.**
- A button styled with `AI_BUTTON_STYLE` and `glyphs.AiMark` (as Express mode does) in the
  analyst's tools.
- It opens a `Modal` "Email draft": subject, greeting, pending requests grouped by category
  with their numbers, due date, portal link, sign-off. One "Copy email" button. The text is
  built in a new pure function in `requestData.ts` (`requestEmailDraft(companyId)`), from the
  same list the page shows. A short "generating" state makes the AI step visible.
- Decide whether the email lists every request or only pending ones (recommend pending).

**F12. Client view.** Already true in `useRequestsWorkspace`: the due date is text for a client
and the Info Request button is analyst-only. Verify after the Tier 3 move and add a test.

**F13. Inline answers for the client.**
- Today: `RequestRow.tsx:122`, `viewer === 'sender' && !expanded ? answerSummary(req) : null`,
  and `Requests.tsx:352` passes `viewer="recipient"` for a client.
- Change: add an `inlineAnswers` prop to `RequestRow` (default: `viewer === 'sender'`), and pass
  `true` from `useRequestsWorkspace` for every viewer. The external portal is unchanged.
- The "Answered by …" label is sender-only today; for the client show "Answered · date".

**Risk:** the company Requests Tier 3 already holds four tabs, the meter, five tools and the
due date. Three more controls will not fit at 1280px. Plan: Preview and Copy as icon buttons,
the AI button icon-only below a breakpoint (`useNarrow` exists in `shared.tsx`).

### WP4. Request builder becomes "edit requests" (F14–F16) — large

Today `InformationRequest.tsx` always starts from the Standard template and only appends
(`sendInformationRequest` → `appendRequests`). It never loads what was already sent.

**Data (`request-portal/model.ts`, `store.ts`, `p10-company-documents/requestData.ts`)**
- `InformationRequest` gets `hidden?: boolean`. Hidden requests are excluded from the
  recipient's list, `requestCounts`, `openTasksOf` and the email draft; the sender sees them
  dimmed with a "Hidden from client" chip.
- New `saveRequests(companyId, { added, edited, hidden, recipients, dueDate, introduction, email })`
  replaces `sendInformationRequest`: it appends new requests, updates wording of unanswered
  ones, sets `hidden`, and records a batch with `emailed: boolean`.
- New `existingDrafts(companyId)`: the company's current requests as builder rows, each with
  `answered` (from `isResolved`) and its `answerSummary`.

**Builder (`InformationRequest.tsx`)**
- With existing requests the page opens on them (title "Edit requests"), not on a template.
  The template picker stays for "Add to current".
- **F16.** An answered row shows an "Answered" chip and the answer under the title; its `Input`
  and response-type `Select` are read-only with the reason in a tooltip; its delete button is
  replaced by "Hide from client" / "Unhide". Unanswered sent rows stay editable; delete on them
  asks for confirmation. The demo company (`abc-co`) already has answered requests in its seed,
  so the example appears without new fixtures.
- **F14.** A count in Tier 3, left of the actions: "3 new requests since last save" (also edited
  and hidden counts if non-zero). It comes from the existing `snapshot` / `baseline` comparison,
  extended to diff by row key. Announce it with `role="status"`.
- **F15.** Replace the Send button with a split Save button: primary "Save & Send Email", menu
  option "Save (no email)". Both call `saveRequests`; the confirmation banner on Requests
  (`SENT_NOTE_KEY`) says which happened. After Save the baseline resets and the counter clears.
- Validation: recipients are required for "Save & Send Email" only (pending decision 4).

**Follow-through:** the ⋮ menu item "Edit Company Questions and Documents" already points at
this route; the Requests list must render the hidden state for analysts and offer Unhide.

### WP5. Request Templates page (F17) — large

- **Route and entry:** `routes.admin.requestTemplates = '/admin/request-templates'`; a new
  screen module (`screens/prototypes/request-templates/`, registered in `registry.ts`); a
  "Request templates" item in `UserMenuOverlay` beside Comp groups. Chrome follows Comp Groups:
  `AppFrame` + `PageHeader title="Request Templates"`, built on `PageTemplate` rules.
- **Layout:** list + detail. Left: the templates (name, request count, last edited), grouped
  "Firm templates" and "Scalar templates (all firms)". Right: the builder's editor for the
  selected template: name, introduction, category list, rows (wording, response type, delete),
  "Add request".
- **Reuse:** extract the builder's category column and draft-row list from
  `InformationRequest.tsx` into a shared `RequestListEditor` used by both pages. Do this as the
  first step of WP5, after WP4 has settled the row design.
- **Data:** move `requestTemplates` (`p10-company-documents/data.ts`) behind a persisted store
  (`usePersisted`, like View as), add `scope: 'firm' | 'global'`, and have the builder's
  template picker read from it so edits show up there.
- **Tier 3:** New template · Duplicate · Delete on the left of the actions; unsaved-changes
  count and Save on the right, matching WP4.
- **Roles:** firm users edit firm templates; global templates are read-only with "Duplicate to
  firm" unless the super-user switch is on (decision 7). Clients do not see the page.
- No Figma frame exists, so it registers as a prototype screen (`proto:request-templates`).

---

## 4. Sequencing

1. **WP1** and **WP2** first: independent, small, visible.
2. **WP3**, except that "Edit Requests" lands on today's builder.
3. **WP4**: changes the data model, so it goes before anything else that reads request counts.
4. **WP5**: depends on WP4's row design and the extracted editor.

WP1, WP2 and WP3 touch different files apart from `Requests.tsx` / `FirmRequests.tsx`
(WP2 and WP3 both edit them), so WP2 should merge before WP3 starts.

## 5. Definition of done

- Every change to `apps/product` goes through the `scalar-forge` skill; `npm run verify:product` passes.
- The stylesheet fix for F1 has a test; `npm run verify` passes.
- Tokens only, light mode, no pagination (AI-GUIDE R1–R15); nav changes match the amended
  `docs/navigation-3-tier-system.md`.
- Each screen is checked in the browser as both Scalar analyst and Client user, at 1280px and
  at a wide viewport, with a screenshot per feedback item for the stakeholders.
- File header comments that describe the old placement are rewritten.

## 6. Files touched

| File | WP |
|---|---|
| `src/styles/components.css`, header component test | 1 |
| `apps/product/src/screens/prototypes/request-portal/RequestRow.tsx` | 1, 3 |
| `…/request-portal/FileUpload.tsx` | 1 |
| `…/request-portal/model.ts`, `store.ts` | 4 |
| `apps/product/src/screens/p05-documents/FirmRequests.tsx` | 2, 3 |
| `…/p05-documents/Documents.tsx` | 2 |
| `apps/product/src/screens/p10-company-documents/Requests.tsx`, `shared.tsx` | 3, 4 |
| `…/p10-company-documents/requestData.ts` | 3, 4 |
| `…/p10-company-documents/InformationRequest.tsx` | 4, 5 |
| `…/p10-company-documents/data.ts` | 5 |
| `apps/product/src/routes.ts`, `registry.ts`, `shell/overlays/UserMenuOverlay.tsx`, `shell/PrototypePanel.tsx` | 5 |
| new `apps/product/src/screens/prototypes/request-templates/` | 5 |
| `docs/navigation-3-tier-system.md` | 2 |
