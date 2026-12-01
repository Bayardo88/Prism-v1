# Review of the 19 links on the prototype homepage

Site: https://scalar-request-portal-express-mode.netlify.app (deploy of `8e2f6e9`, 11 Nov 2026).
Method: every link was opened on the live site and its chrome, toolbar, counts and buttons were recorded.
Nothing has been changed. This is the analysis only; section 5 lists the decisions I need from you.

## 1. Summary

- The 19 links are two different products side by side. Links 1–11 (down to "Expired link") are the **portal**: one screen that changes with who sent the request and who is looking. Links 12–19 are the **platform**: the product's own Requests pages, builder and templates.
- The biggest overlap is the **sender's view**. It exists twice, built differently: five portal links (2, 3, 6, 8, 10) and three platform links (12, 14, 15). They show the same job with different toolbars, different builders and different sample data.
- The stakeholder feedback from this month (Preview recipient page, Copy link, Draft email, Edit Requests, the eye, Add category, the five request types) is only on the platform links. The portal sender links still show the older "Info Request" button and its own builder.
- Six links differ from a neighbour by one switch only (role or brand). They could be merged if a visible switch is acceptable instead of a separate link.
- My recommendation is to go from 19 links to 11, grouped under three headings. Details in section 4.

## 2. What each link shows

"Chrome" is what surrounds the list: **Portal** = the recipient's page (logo, Login, Contact Us, Privacy Policy); **Platform** = the product navigation (Intelligence, Valuations, Waterfalls, Documents, Reports).

### Above "Expired link" (portal)

| # | Link | Chrome | List | What is specific to it |
|---|---|---|---|---|
| 1 | Scalar → single company | Portal | 29 requests, 5 done | Express mode button; the base recipient view |
| 2 | Scalar → single company, as a Scalar user | Platform (firm Documents › Requests) | 29, 5 done | Due date change, "Sent to" filter, **Info Request** (in-portal builder and email review) |
| 3 | Scalar → company with no requests, as a Scalar user | Platform | Empty | "New Info Request" and "Start from a template" |
| 4 | Scalar → company with no requests | Portal | Empty | "No requests yet" message only |
| 5 | Scalar → single company, 409A (12 requests) | Portal | 12, 0 done | Same as 1 with a shorter list and "409A" in the header |
| 6 | Scalar → single company, 409A, as a Scalar user | Platform | 12, 0 done | Same as 2 with the shorter list |
| 7 | Scalar → fund admin | Portal | 29, 5 done | Company switcher in the top bar (three companies), "ASC 820 Fair Value", overdue due date |
| 8 | Scalar → fund admin, as a Scalar user | Platform | 29, 5 done | Same as 2; the recipient is Jordan Reyes and the company is in the top bar |
| 9 | Firm → portfolio company | Portal | 29, 5 done | Same as 1 with the firm's logo and "Powered by Scalar" in Privacy and Help |
| 10 | Firm → portfolio company, as a firm user | Platform | 29, 5 done | Same as 2; signed in as the firm user instead of the Scalar user |
| 11 | Expired link | Portal | None | "This link has expired", email a new link or log in |

### Below "Expired link" (platform)

| # | Link | Chrome | List | What is specific to it |
|---|---|---|---|---|
| 12 | Platform → company requests, as a Scalar user | Platform (company: Summary, Financials, …) | 29, **all 29 done** | Preview recipient page, Copy portal link, Draft email, Edit Requests |
| 13 | Platform → company requests, as a client user | Platform (company) | 29, all done | Same as 12 without the four sender tools |
| 14 | Platform → edit requests, as a Scalar user | Platform (company) | 29 sent | The builder on sent requests: eye, Add category, template and recipient dropdowns, Save & Send Email |
| 15 | Platform → firm requests, as a Scalar user | Platform (firm Documents › Requests) | Company list + 29, 24 done | Fund filter, "With pending only", the same four sender tools as 12 |
| 16 | Platform → firm requests, as a client user | Platform (firm) | Same | Same as 15 without the sender tools |
| 17 | Platform → firm documents | Platform (firm) | Documents, no requests | The All documents tab |
| 18 | Request templates, as a firm admin | Platform | 3 templates | Template editor |
| 19 | Request templates, as a Scalar super user | Platform | 3 templates | Same as 18 plus the Firm filter and the "Scalar super user" chip |

## 3. Findings

### 3.1 The sender's view exists twice

| | Portal sender links (2, 3, 6, 8, 10) | Platform links (12, 14, 15) |
|---|---|---|
| Main button | Info Request | Edit Requests |
| Builder | In-portal builder: description per request, Add question / Add document, rename and delete categories, email review step | Platform builder: Add from template, eye to hide answered requests, Add category, Save & Send Email / Save (no email) |
| Preview recipient page, Copy link, Draft email | No | Yes |
| Hide a request from the recipient | No | Yes |
| Request types | The five types (reordered in the last deploy) | The five types |
| Sample data | Its own sample: 5 of 29 done | The company's saved list |
| Prototype panel | Hidden | Shown |

Link 2 and link 15 even share the same surrounding page (firm Documents › Requests with "Open company"), with different toolbars. A stakeholder who opens both will read them as two versions of one screen and ask which is current.

### 3.2 Links that differ by one switch

| Pair | The only difference | Already switchable on the page? |
|---|---|---|
| 12 ↔ 13 | Scalar analyst vs client user | Yes, Prototype panel |
| 15 ↔ 16 | Scalar analyst vs client user | Yes, Prototype panel |
| 18 ↔ 19 | Firm admin vs Scalar super user | Yes, Prototype panel |
| 1 ↔ 9 | Scalar logo vs firm logo, "Powered by Scalar" | No (the panel is hidden on portal links) |
| 2 ↔ 10 | Signed-in user's initials, due date | No |
| 1 ↔ 5, 2 ↔ 6 | 29 requests vs 12 | No |

### 3.3 Links with little to show

- **4, recipient with no requests.** A recipient gets a link only once requests are sent, so this state is rarely reachable. It is one message on an empty page.
- **17, firm documents.** It has no request content. It is one click away from 15 and 16 through the All documents tab.
- **14, edit requests.** It is one click away from 12 (Edit Requests). It is worth keeping as a direct link only because most of this month's feedback lives there.

### 3.4 Sample data works against the demo

- **12, 13 and 14 open on a finished list.** ABC Co's saved list is seeded fully resolved (29 of 29). So Draft email has nothing pending to list, every row in Edit Requests is locked, and the client view has nothing to answer. The pending-only email and the eye are hard to show from these links.
- **Three different report dates** appear for the same company: 06/30/2026 on the portal links, 12/31/2024 on the company pages, 03/31/2025 on the firm pages.
- **Due dates differ** between a recipient link and its sender pair (for example 18 days remaining on 1, "Due 11/28" on 2), because each keeps its own sample.

### 3.5 Naming and framing

- The homepage title and introduction describe only the portal and Express mode. Links 12–19 are not the portal.
- "As a client user" (13, 16) and the recipient views (1, 5, 7, 9) are both "what the client sees", in two places: signed in to the platform, or through the emailed link. The names do not say which.
- "Preview recipient page" on 12 and 15 opens a 20th view that is not on the list: the portal reading the company's real saved list.

## 4. Recommendation: 19 links to 11

Group the homepage under three headings and keep one link per distinct view.

**What the recipient gets (emailed link)**

| Keep | From | Note |
|---|---|---|
| Scalar → single company | 1 | Base recipient view with Express mode |
| Scalar → fund admin | 7 | The only multi-company view |
| Firm → portfolio company | 9 | The only firm-branded view |
| Expired link | 11 | Unique |

**What the sender does (platform)**

| Keep | From | Note |
|---|---|---|
| Company requests, as a Scalar user | 12 | Change the sample so it opens with requests pending |
| Edit requests | 14 | Direct link to the builder |
| New information request | new | The builder on a company with nothing sent; replaces 3 |
| Firm requests, as a Scalar user | 15 | |
| Request templates, as a firm admin | 18 | |
| Request templates, as a Scalar super user | 19 | Kept apart because the super user view was a specific request |

**What a signed-in client sees (platform)**

| Keep | From | Note |
|---|---|---|
| Company requests, as a client user | 13 | Rename so it is not confused with the emailed link |

**Remove or merge**

| Link | Action | Why |
|---|---|---|
| 2, 6, 8, 10 | Remove | The older sender view; replaced by 12 and 15 |
| 3 | Replace | With the platform's own empty state and builder |
| 4 | Remove | Rarely reachable, one message |
| 5 | Remove | Same as 1 with fewer rows |
| 16 | Remove | One switch away from 15 in the Prototype panel |
| 17 | Remove | No request content, one tab away from 15 |

What removing the portal sender links would lose: the in-portal builder (description per request, rename and delete categories) and the email review step with one link per recipient. If stakeholders still need to see those, the alternative is to keep link 2 only, labelled as the earlier design.

## 5. Decisions needed before I change anything

1. **Which sender view is the current one?** Platform (12, 14, 15), as recommended, or the portal sender links (2, 3, 6, 8, 10)? Everything else follows from this.
2. **Remove or keep-but-label?** Delete the redundant links from the homepage, or keep them under an "Earlier versions" heading.
3. **Role pairs:** keep separate links for client user and super user (as recommended for 13 and 19), or rely on the Prototype panel switch.
4. **Sample data:** may I reseed ABC Co's saved list so links 12–14 open with requests pending?
5. **Homepage:** may I add the three headings and rewrite the introduction to cover the platform pages? The link names you asked me to preserve earlier would stay as they are for every link that is kept.

## 6. Outcome (11 Nov 2026)

Decisions taken: the platform pages are the current sender view; redundant links are deleted; client user and super user keep their own links; ABC Co is reseeded; the homepage gets the three headings and a new introduction.

Done in `scripts/build-portal-site.mjs` (11 links under three headings) and in the seed (`seedTasksOf`: ABC Co starts with 4 documents and 3 questions pending, 22 of 29 done; the saved-list keys moved to v3 so browsers that already opened the site get the new list). The removed pages still exist in the product; only their homepage links and short URLs are gone.
