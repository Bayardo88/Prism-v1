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
const INTRO = 'Scalar prototype of information requests, end to end: the page a recipient opens from the emailed link (with Express mode: drop every document or paste notes, and the portal suggests which request each one answers), and the platform pages where a Scalar or firm user sends, edits and follows those requests. Answers stay in your browser only.';

const portal = (query) => `/prototypes/request-portal/abc-co-request?${query}&controls=off`;

/**
 * The homepage, by heading. Each link: slug · name · what it shows · the product route it opens.
 * Order is the order on the page. One link per distinct view (docs/plans/portal-links-review.md).
 */
const GROUPS = [
  ['What the recipient gets', 'The page behind the link in the request email.', [
    ['scalar-to-company', 'Scalar → single company', 'What the company sees when Scalar sends the request', portal('state=default&scenario=scalar-company&viewer=responder&link=active')],
    ['scalar-to-fund-admin', 'Scalar → fund admin', 'ASC 820 Fair Value; one admin answers for several companies, switched in the top bar', portal('state=default&scenario=scalar-fund-admin&viewer=responder&link=active')],
    ['firm-to-portfolio-company', 'Firm → portfolio company', 'Firm logo, “Powered by Scalar” in Privacy and Help', portal('state=default&scenario=firm-company&viewer=responder&link=active')],
    ['expired-link', 'Expired link', 'No requests shown; email a new link or log in', portal('state=default&scenario=scalar-company&viewer=responder&link=expired')],
  ]],
  ['What the sender does', 'The platform pages a Scalar or firm user works in.', [
    ['company-requests-scalar-user', 'Platform → company requests, as a Scalar user', 'One company’s requests: preview recipient page, copy link, Draft email and Edit Requests in the toolbar', '/companies/abc-co/documents/requests?state=default'],
    ['edit-requests-scalar-user', 'Platform → edit requests, as a Scalar user', 'The builder on requests already sent: answered ones locked or hidden, new ones and new categories added, Save & Send Email or Save (no email)', '/companies/abc-co/documents/information-request?state=edit'],
    ['new-information-request-scalar-user', 'Platform → new information request, as a Scalar user', 'The builder on a new request: start from a template, pick the recipients, the due date and each request’s type', '/companies/abc-co/documents/information-request'],
    ['firm-requests-scalar-user', 'Platform → firm requests, as a Scalar user', 'Every company on the left, its requests on the right; filters and tools in one toolbar', '/documents/requests?state=default'],
    ['request-templates-firm-admin', 'Request templates, as a firm admin', 'A firm admin edits their own firm’s request templates', '/admin/request-templates?state=default'],
    ['request-templates-scalar-super-user', 'Request templates, as a Scalar super user', 'Scalar staff pick any firm and edit its templates', '/admin/request-templates?state=super-user'],
  ]],
  ['What a signed-in client sees', 'The same requests for a client user who logs in to the platform instead of using the emailed link.', [
    ['company-requests-client-user', 'Platform → company requests, as a client user', 'The client’s view: answers and uploads only, hidden requests left out', '/companies/abc-co/documents/requests?state=client'],
  ]],
];
const LINKS = GROUPS.flatMap(([, , links]) => links);

const STYLE = 'body{font-family:Inter,system-ui,sans-serif;color:#1d2433;background:#fff;margin:0;padding:32px 16px}main{max-width:720px;margin:0 auto}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:32px 0 2px}h2+p{font-size:14px;margin:0 0 8px}p{color:#5b6475;margin:0 0 24px}ul{list-style:none;padding:0;margin:0}li{border-top:1px solid #e3e6ec;padding:14px 0}a{color:#1f3c88;font-weight:600;text-decoration:none}a:hover{text-decoration:underline}code{display:block;color:#5b6475;font-size:13px;margin-top:2px}small{display:block;color:#5b6475;font-size:14px;margin-top:2px}';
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

const sections = GROUPS.map(([heading, about, links]) => `<h2>${esc(heading)}</h2><p>${esc(about)}</p><ul>${links.map(([slug, name, note]) =>
  `<li><a href="/${slug}">${esc(name)}</a><small>${esc(note)}</small><code>${HOST}/${slug}</code></li>`).join('')}</ul>`).join('');
await writeFile(join(out, 'index.html'), page(`${TITLE} — Scalar prototype`, '',
  `<img src="/scalar-wordmark-navy.png" alt="Scalar" style="display:block;height:32px;width:auto;margin-bottom:24px" /><h1>${esc(TITLE)}</h1><p>${esc(INTRO)}</p>${sections}`));

for (const [slug, name, , route] of LINKS) {
  const target = `/apps/product/index.html#${route}`;
  await mkdir(join(out, slug), { recursive: true });
  await writeFile(join(out, slug, 'index.html'), page(`${name} — ${TITLE} prototype`,
    `<meta http-equiv="refresh" content="0; url=${esc(target)}" /><script>location.replace(${JSON.stringify(target)});</script>`,
    `<a href="${esc(target)}">Open ${esc(name)}</a>`));
}
console.log(`portal-site: ${LINKS.length} links staged in ${out}`);
