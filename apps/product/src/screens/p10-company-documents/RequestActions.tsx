/**
 * The analyst's request actions, the last items of Tier 3 on Requests (company
 * and firm): Preview recipient page, copy the portal link, Draft email (Scalar
 * AI writes a copy-paste email listing the pending requests with the link), then
 * Edit Requests — or Info Request while nothing has been sent. A client user
 * gets none of them.
 *
 * `PortalLinkTools` (preview + copy link) is also in the request builder's Tier 3.
 *
 * Prototype: the email is assembled in the browser; nothing is sent.
 */
import { useEffect, useState } from 'react';
import {
  AiOutline, Button, ButtonIcon, Icon, Modal, Text, Textarea, glyphs, icons, radius, space,
} from '@scalar/design-system';
import { href, navigate } from '../../router.js';
import { routes } from '../../routes.js';
import type { Company } from '../../data/fixtures.js';
import { AI_BUTTON_STYLE } from '../prototypes/request-portal/ExpressMode.js';
import {
  isResolved, requestNumber, responseTypeLabel, type Category, type InformationRequest,
} from '../prototypes/request-portal/model.js';
import { withAdded } from './requestData.js';

type Notify = (tone: 'positive' | 'negative' | 'info', text: string) => void;

const fmt = (iso: string) => { const [y, m, d] = iso.split('-'); return `${m}/${d}/${y}`; };

/** The recipient's page for a company's requests (what the request email links to). */
export const portalHref = (companyId: string) => `${href(routes.prototypes.requestPortal(`${companyId}-request`))}?company=${encodeURIComponent(companyId)}`;
const portalUrl = (companyId: string) => `${window.location.origin}${window.location.pathname}${portalHref(companyId)}`;

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/** Preview recipient page, and the icon that copies its link. */
export function PortalLinkTools({ companyId, notify }: { companyId: string; notify: Notify }) {
  const copy = async () => {
    const ok = await copyText(portalUrl(companyId));
    notify(ok ? 'positive' : 'negative', ok ? 'Portal link copied.' : 'The link could not be copied. Open the preview and copy its address.');
  };
  return (
    <>
      {/* Prototype: what a recipient sees from the request email. */}
      <Button variant="tertiary" size="xs" asChild>
        <a href={portalHref(companyId)}>Preview recipient page</a>
      </Button>
      <ButtonIcon variant="tertiary" size="xs" label="Copy portal link" onClick={() => void copy()}
        icon={<Icon size="s" tone="inherit"><icons.ContentCopy /></Icon>} />
    </>
  );
}

/** The email, as plain text: greeting, introduction, the requests still pending by category, the link. Completed ones are left out. */
export function requestEmail(company: Company, requests: readonly InformationRequest[], every: readonly InformationRequest[], introduction: string[], dueDate: string, categories: readonly Category[] = withAdded([])): string {
  const pending = requests.filter((r) => !isResolved(r, every));
  const intro = introduction.map((p) => p.replace('{company}', company.name).replace('{sender}', 'Scalar'));
  // The stored introduction opens with its own greeting and closes with its own sign-off.
  const lines = [
    `Subject: Information request for ${company.name} — due ${fmt(dueDate)}`,
    '',
    ...(intro.length ? intro.slice(0, -1).flatMap((p) => [p, '']) : [`Hello ${company.name} team,`, '']),
    pending.length
      ? `We have ${pending.length} request${pending.length === 1 ? '' : 's'} still pending for you. Please answer or upload each one by ${fmt(dueDate)}.`
      : 'Every request we sent you has been answered. Nothing is pending.',
    '',
  ];
  for (const c of categories) {
    const items = pending.filter((r) => r.categoryId === c.id);
    if (!items.length) continue;
    lines.push(`${c.order}. ${c.name}`);
    for (const r of items) lines.push(`  ${requestNumber(r)}  ${r.title} (${responseTypeLabel[r.responseType]})`);
    lines.push('');
  }
  lines.push(pending.length ? 'Answer and upload here:' : 'See your responses here:', portalUrl(company.id), '', intro.length ? intro[intro.length - 1]! : 'Thank you,\nScalar');
  return lines.join('\n');
}

function EmailDialog({ open, onClose, text, companyId, notify }: { open: boolean; onClose: () => void; text: string; companyId: string; notify: Notify }) {
  const [writing, setWriting] = useState(true);
  useEffect(() => {
    if (!open) return undefined;
    setWriting(true);
    const t = window.setTimeout(() => setWriting(false), 1400);
    return () => window.clearTimeout(t);
  }, [open]);
  const copy = async () => {
    const ok = await copyText(text);
    notify(ok ? 'positive' : 'negative', ok ? 'Email copied. Paste it into your mail app.' : 'The email could not be copied. Select the text and copy it.');
    if (ok) onClose();
  };
  // The link on its own, for an analyst who will send it some other way: the dialog stays open.
  const copyLink = async () => {
    const ok = await copyText(portalUrl(companyId));
    notify(ok ? 'positive' : 'negative', ok ? 'Portal link copied.' : 'The link could not be copied. Open the preview and copy its address.');
  };
  return (
    <Modal open={open} onClose={onClose} title="Email with the pending requests" size="l"
      footer={<>
        <Text step="s" tone="tertiary" style={{ marginRight: 'auto' }}>Prototype: written in your browser. Nothing is sent.</Text>
        <Button variant="secondary" onClick={onClose}>Close</Button>
        <Button variant="secondary" leadingIcon={<Icon size="s" tone="inherit"><icons.Link /></Icon>} onClick={() => void copyLink()}>Copy link</Button>
        <Button disabled={writing} leadingIcon={<Icon size="s" tone="inherit"><icons.ContentCopy /></Icon>} onClick={() => void copy()}>Copy email</Button>
      </>}
    >
      <AiOutline active={writing} style={{ borderRadius: radius.s }}>
        {writing ? (
          <div role="status" style={{ display: 'flex', alignItems: 'center', gap: space.s, padding: space.l }}>
            <Icon size="s" tone="ai"><glyphs.AiMark /></Icon>
            <Text step="m">Scalar AI is writing the email…</Text>
          </div>
        ) : (
          <Textarea aria-label="Email text" readOnly rows={18} value={text} onFocus={(e) => e.currentTarget.select()} />
        )}
      </AiOutline>
    </Modal>
  );
}

export function RequestActions({ company, requests, every, introduction, dueDate, categories, notify }: {
  company: Company;
  /** The requests the client sees (top level, none hidden). */
  requests: readonly InformationRequest[];
  every: readonly InformationRequest[];
  introduction: string[];
  dueDate: string;
  /** The standard categories and any the sender added for this company. */
  categories: readonly Category[];
  notify: Notify;
}) {
  const [emailOpen, setEmailOpen] = useState(false);
  const sent = requests.length > 0;
  return (
    <>
      {sent && (
        <>
          <PortalLinkTools companyId={company.id} notify={notify} />
          <Button size="xs" variant="secondary" style={AI_BUTTON_STYLE} leadingIcon={<Icon size="s" tone="inherit"><glyphs.AiMark /></Icon>} onClick={() => setEmailOpen(true)}>
            Draft email
          </Button>
        </>
      )}
      {/* Once requests exist the builder opens on them: answered ones locked, pending ones editable, new ones added. */}
      <Button
        variant="primary"
        size="xs"
        leadingIcon={<Icon size="s" tone="inherit">{sent ? <icons.EditNote /> : <icons.Mail />}</Icon>}
        onClick={() => navigate(routes.company.informationRequest(company.id), sent ? 'edit' : undefined)}
      >
        {sent ? 'Edit Requests' : 'Info Request'}
      </Button>
      <EmailDialog open={emailOpen} onClose={() => setEmailOpen(false)} notify={notify} companyId={company.id}
        text={emailOpen ? requestEmail(company, requests, every, introduction, dueDate, categories) : ''} />
    </>
  );
}
