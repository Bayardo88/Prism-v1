# Form conventions for internal pages

Rules settled by the UX audit (G6, G7, G9). They apply to Firm Settings, Account, User Management, Audit Logs and Comp Groups.

## Switch or checkbox
- **Switch**: a setting that takes effect as a state of the product (SCIM provisioning, Two-factor). Label names the feature, not the action.
- **Checkbox**: a choice inside a form that is saved with the rest (Features tab options, permission matrix, row selection). Add a `description` when the effect is not obvious.
- Security-affecting settings always carry visible helper text; a tooltip may add detail, never carry the only explanation.

## Heading ladder
One `Heading level={1}` per page (the page title in `PageHeader`, or the tab's own title), `level={2}` for sections, field labels are `Label`, never headings. Set sizes with `step`, never by hand.

## Widths
Forms use a `rem` max-width (40rem for a form column, 28 to 36rem for a single control), never a percentage of the page. Prose stays under about 70 characters a line. There are no width tokens yet; add them to Figma first.

## Removal
Cheap to reverse (a row, a mapping, a recipient): remove at once and offer Undo (`useUndoToast`). Hard to reverse or security-changing: `ConfirmationDialog` that names the object and the consequence.

## Dates
Always through `formatDate` / `formatDateTime` / `parseUsDate` in `apps/product/src/domain`.
