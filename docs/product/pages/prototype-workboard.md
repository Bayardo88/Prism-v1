# Workboard (prototype)

Built from the `workboard-v2` Figma file (`mZ0cFiczRr3UCglYIO6Ot0`, page *Workboard — Screens v2*). Prototype: the frames are not in the
full-product file, so states carry `proto:workboard:N` ids.

**Purpose.** See every valuation the team is working, the next step it is on and when it is due; tick a step off, change it, open the
valuation; spot what is blocked; assign people to models.

**How users get here.** The Tool switch in the Primary Menu (Valuations ↔ Workboard). `/workboard` is Current Valuations.

**Chrome.** Tier 1 is Workboard · Companies (`AppFrame area="workboard"`). Tier 2 is the five tabs (`routes.workboard.*`) and the user selector.
Tier 3 is the saved view and the view tools (Calendar · Grid · Timeline · Settings · Leaderboard) with "Total Valuations: N".

| Route | Screen | States (Figma) |
|---|---|---|
| `/workboard` | Current Valuations | grid `8:6642` · valuation `16:1513` · actions `32:9267` · calendar `26:6269` · timeline `26:7123` · leaderboard `26:8091` · settings `26:9145` |
| `/workboard/past` | Past Valuations | `25:4931` |
| `/workboard/operations` | Operations | `25:6359` |
| `/workboard/models` | Models | `25:8079` |
| `/workboard/assignments` | Assignments | empty `38:8722` · project list `38:9272` · filled `38:9852` |

**Components.** `DataGrid` + `ColumnHeader` + `AddColumn`, `ActionPill`, `StepMenu`, `DueDatePill`, `ActionTag`, `WorkCalendar`, `WorkTimeline`,
`PeriodToolbar`, `ValuationModal` and its parts, `Switch`, `ProgressBar`, `Alert`, `Chip`, `Avatar`. Tones are the Workflow tones (known gap 13);
Settings offers Brand, AI and Yellow only (read-me D1).

**Gaps.** The Modals page (`35:196`: New View, User Groups, colour and calendar settings, e-mails, copy to measurement date, delete document) is not built.
Company rows are flat (the Figma grid nests children under a parent). The 16-step read-only Status chip (D2) is not built. Data is illustrative.

**Actions dropdown logic** (`actionsFlow.ts`, tested). One ordered checklist drives the Valuation dialog:
- A valuation that has not started shows **Send Onboarding to Client** as its next action and a **Pending** chip.
- Choosing an action in the dropdown makes it the current one, plays the Action Pill's tick on the header button (circle closes into a check, label struck through, ~520ms), then shows the **next action in line** (the first open one after it, else the first open one overall). Reduced motion skips the animation.
- The chip is **Pending** (nothing done) · **In progress** · **Complete** (everything settled). Assigning the model one way (Argentina, Other Analyst, No Support) skips the other two.
- Un-ticking reopens the first open action. When the grid has a matching step, the row's Next step follows.

**Onboarding email.** "Start Onboarding Email" on the Valuation dialog and "Onboarding Email › Open" in its Actions dropdown open the same
**Draft Onboarding Email** modal (workboard-v2 `37:602`, `OnboardingEmail.tsx`). Left: the Onboarding Contact, then the requests built the way the request
portal's builder builds them (`request-portal/NewRequest.tsx`): a Template select (picking one starts every row included), and the template's
requests grouped by category ("1. Corporate & Legal · 2 of 2 included"), numbered 1.1, 1.2… (— when unticked), each with its answer type and an
include checkbox; a category checkbox includes or clears the group. Right: the AI chip **Draft Onboarding Email**. Pressing it runs
the same AI step as the request portal's "Draft email" (`p10-company-documents/RequestActions.tsx`: `AiOutline` around "Scalar AI is writing the
email…", ~1.4s) and then shows the **Suggested email preview**; the chips Proofread, Rewrite, Concise, Friendly and Professional rewrite it the same
way, and the email lists the included requests by category, numbered, as the portal's request email does. **Copy Email** and **Send Email** stay disabled until there is a draft. Sending (or copying
the email to send it yourself) is the "Send Onboarding to Client" action: the header plays the tick and moves to the next action, the chip becomes
In progress, a toast confirms, and the button reads "Onboarding Email sent: 0 / N Documents 0 / N Questions" (upload requests / the rest) for what was included. The email is
prototype-only: nothing is sent, the text is built in the browser, and the link is the portal's responder view plus a token.
