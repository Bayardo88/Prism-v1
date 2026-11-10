/**
 * Stages the Unified Request Portal prototype site (the one deployed by hand to
 * https://scalar-request-portal-express-mode.netlify.app) into `portal-site/`:
 * a homepage that lists every view by name, one folder per link that redirects
 * into the product prototype, and the built product itself.
 *
 *   npm run build && npm run build:product && node scripts/build-portal-site.mjs
 *   netlify deploy --dir portal-site --prod --no-build --site <site id>
 *
 * A new view is one more entry in LINKS. Not part of the published package.
 */
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'portal-site');
const HOST = 'scalar-request-portal-express-mode.netlify.app';
const TITLE = 'Unified Request Portal · Express Mode';
const INTRO = 'Scalar prototype with Express mode: drop every document or paste notes, and the portal suggests which request each one answers. Every view of the current portal is here. Answers stay in your browser only.';

const portal = (query) => `/prototypes/request-portal/abc-co-request?${query}&controls=off`;

/** slug · name · what it shows · the product route it opens. Order is the order on the page. */
const LINKS = [
  ['scalar-to-company', 'Scalar → single company', 'What the company sees when Scalar sends the request', portal('state=default&scenario=scalar-company&viewer=responder&link=active')],
  ['scalar-to-company-scalar-user', 'Scalar → single company, as a Scalar user', 'The sender’s view: due date can be changed', portal('state=default&scenario=scalar-company&viewer=sender&link=active')],
  ['scalar-to-company-no-requests-scalar-user', 'Scalar → company with no requests, as a Scalar user', 'The empty state: New Info Request or start from a template', portal('state=empty&scenario=scalar-company&viewer=sender&link=active')],
  ['scalar-to-company-no-requests', 'Scalar → company with no requests', 'What the company sees before anything is sent', portal('state=empty&scenario=scalar-company&viewer=responder&link=active')],
  ['scalar-to-company-409a', 'Scalar → single company, 409A (12 requests)', 'A short 409A request, to see a smaller list', portal('state=default&scenario=scalar-company-409a&viewer=responder&link=active')],
  ['scalar-to-company-409a-scalar-user', 'Scalar → single company, 409A, as a Scalar user', 'The sender’s view of the short 409A request', portal('state=default&scenario=scalar-company-409a&viewer=sender&link=active')],
  ['scalar-to-fund-admin', 'Scalar → fund admin', 'ASC 820 Fair Value; one admin answers for several companies, switched in the top bar', portal('state=default&scenario=scalar-fund-admin&viewer=responder&link=active')],
  ['scalar-to-fund-admin-scalar-user', 'Scalar → fund admin, as a Scalar user', 'The sender’s view of the fund-admin request', portal('state=default&scenario=scalar-fund-admin&viewer=sender&link=active')],
  ['firm-to-portfolio-company', 'Firm → portfolio company', 'Firm logo, “Powered by Scalar” in Privacy and Help', portal('state=default&scenario=firm-company&viewer=responder&link=active')],
  ['firm-to-portfolio-company-firm-user', 'Firm → portfolio company, as a firm user', 'The firm’s view: due date can be changed', portal('state=default&scenario=firm-company&viewer=sender&link=active')],
  ['expired-link', 'Expired link', 'No requests shown; email a new link or log in', portal('state=default&scenario=scalar-company&viewer=responder&link=expired')],
  // Stakeholder feedback, Nov 2026: the platform's own Requests pages, the builder on sent requests, Request Templates.
  ['company-requests-scalar-user', 'Platform → company requests, as a Scalar user', 'One company’s requests: preview recipient page, copy link, Draft email and Edit Requests in the toolbar', '/companies/abc-co/documents/requests?state=default'],
  ['company-requests-client-user', 'Platform → company requests, as a client user', 'The client’s view: answers and uploads only, hidden requests left out', '/companies/abc-co/documents/requests?state=client'],
  ['edit-requests-scalar-user', 'Platform → edit requests, as a Scalar user', 'The builder on requests already sent: answered ones locked or hidden, new ones added, Save & Send Email or Save (no email)', '/companies/abc-co/documents/information-request?state=edit'],
  ['firm-requests-scalar-user', 'Platform → firm requests, as a Scalar user', 'Every company on the left, its requests on the right; filters and tools in one toolbar', '/documents/requests?state=default'],
  ['firm-requests-client-user', 'Platform → firm requests, as a client user', 'The same page without the sender’s tools', '/documents/requests?state=client'],
  ['firm-documents', 'Platform → firm documents', 'All documents, with the document tools in the toolbar', '/documents'],
  ['request-templates-firm-admin', 'Request templates, as a firm admin', 'A firm admin edits their own firm’s request templates', '/admin/request-templates?state=default'],
  ['request-templates-scalar-super-user', 'Request templates, as a Scalar super user', 'Scalar staff pick any firm and edit its templates', '/admin/request-templates?state=super-user'],
];

const STYLE = 'body{font-family:Inter,system-ui,sans-serif;color:#1d2433;background:#fff;margin:0;padding:32px 16px}main{max-width:720px;margin:0 auto}h1{font-size:22px;margin:0 0 4px}p{color:#5b6475;margin:0 0 24px}ul{list-style:none;padding:0;margin:0}li{border-top:1px solid #e3e6ec;padding:14px 0}a{color:#1f3c88;font-weight:600;text-decoration:none}a:hover{text-decoration:underline}code{display:block;color:#5b6475;font-size:13px;margin-top:2px}small{display:block;color:#5b6475;font-size:14px;margin-top:2px}';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const page = (title, head, body) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" /><title>${esc(title)}</title>${head}
<style>${STYLE}</style>
</head><body><main>${body}</main></body></html>
`;

await rm(out, { recursive: true, force: true });
await mkdir(join(out, 'apps/product'), { recursive: true });
await cp(join(root, 'dist'), join(out, 'dist'), { recursive: true });
for (const part of ['index.html', 'build', 'assets']) {
  await cp(join(root, 'apps/product', part), join(out, 'apps/product', part), { recursive: true });
}
await cp(join(root, 'apps/product/assets/scalar-wordmark-navy.png'), join(out, 'scalar-wordmark-navy.png'));

const items = LINKS.map(([slug, name, note]) =>
  `<li><a href="/${slug}">${esc(name)}</a><small>${esc(note)}</small><code>${HOST}/${slug}</code></li>`).join('');
await writeFile(join(out, 'index.html'), page(`${TITLE} — Scalar prototype`, '',
  `<img src="/scalar-wordmark-navy.png" alt="Scalar" style="display:block;height:32px;width:auto;margin-bottom:24px" /><h1>${esc(TITLE)}</h1><p>${esc(INTRO)}</p><ul>${items}</ul>`));

for (const [slug, name, , route] of LINKS) {
  const target = `/apps/product/index.html#${route}`;
  await mkdir(join(out, slug), { recursive: true });
  await writeFile(join(out, slug, 'index.html'), page(`${name} — ${TITLE} prototype`,
    `<meta http-equiv="refresh" content="0; url=${esc(target)}" /><script>location.replace(${JSON.stringify(target)});</script>`,
    `<a href="${esc(target)}">Open ${esc(name)}</a>`));
}
console.log(`portal-site: ${LINKS.length} links staged in ${out}`);
