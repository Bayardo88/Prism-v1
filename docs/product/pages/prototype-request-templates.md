# Prototype · Request Templates

**Route:** `#/admin/request-templates`
**Source:** stakeholder feedback, Nov 2026 (`docs/plans/stakeholder-feedback-requests-implementation-plan.md`, F17). No Figma frames yet: states are `proto:request-templates:<n>`.
**Code:** `apps/product/src/screens/prototypes/request-templates/`

## Purpose

A firm keeps the request lists its analysts start an Information Request from. The page works like the request builder, and sits beside Comp Groups as firm-level reference data.

## How users get here

User menu → **Request templates** (beside Comp groups). The request builder's *Template* field (and *Add from template* in Edit Requests) reads what is saved here.

| State | Label | Node | Open with |
|---|---|---|---|
| default | Request Templates — firm admin (own firm) | proto:request-templates:1 | `#/admin/request-templates` |
| super-user | Request Templates — Scalar super user (Firm filter, any firm) | proto:request-templates:2 | `#/admin/request-templates?state=super-user` |

Components used: AppFrame, PageHeader, TertiaryMenu, FilterSelect (FilterDropdown + SelectMenu), CompanyRow (the list row of firm Documents), FormField, Input, Textarea, Select, Overline, Button, ButtonIcon, Chip, Alert, Modal, EmptyState, Toast, PrototypePanel.

## Behaviour & rules

- **Left:** the firm's templates (name, request count; *Edited* while a template has unsaved changes). **Right:** the open template — name, introduction (`{company}` and `{sender}` are filled in when a request is sent), then the numbered requests under the portal's categories, each with its wording and how it is answered (Yes / No · Written answer · Date · Upload document). *Add request to <category>* adds a blank one and focuses it.
- **Tier 3:** the firm on the left; on the right *Unsaved changes*, **New template** and **Save**. Save is disabled until something changed, and validates (a template with no name, a request with no wording). Nothing reaches the request builder until Save; saved templates take today's date.
- **Delete template** asks first; the template leaves on Save. Requests already sent from it stay as they are.
- **Roles:** a firm admin sees and edits only their own firm's templates (the firm name is plain text). A **Scalar super user** gets a **Firm** filter in Tier 3 and can edit any firm's; switching firm with unsaved changes asks before discarding them. In the prototype the role is the *Scalar super user* switch in the Prototype panel (View as stays Scalar analyst · Client user); state `super-user` opens the page that way.
- Seed: the signed-in firm (Spatical Ventures) has *Standard valuation request*, *Annual audit* and *Quarterly update*; every other firm starts with the standard one. Kept per firm in this browser; **Reset templates** in the Prototype panel restores the seed.

## Open questions

- Whether a super user's change should be logged or shown to the firm (Audit Logs).
- Whether Scalar publishes a global template that firms copy from.
