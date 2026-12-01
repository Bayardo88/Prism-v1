/**
 * Draft Onboarding Email — the workboard-v2 modal (Figma "Modals · E-mail, report and documents", 37:602:
 * "Draft Onboarding Email — empty" 37:781 / "— drafted" 37:605).
 *
 * Left: the onboarding contact, then the requests built the way the request portal's builder builds them
 * (`request-portal/NewRequest.tsx`): a Template select, and the template's requests grouped by category, numbered
 * (1.1, 1.2…), each with its answer type and an include checkbox. Right: the AI "Draft Onboarding
 * Email" chip. Pressing it makes Scalar AI write the email, the same AI step the request portal uses for its
 * "Draft email" (`p10-company-documents/RequestActions.tsx`: `AiOutline` around "Scalar AI is writing the
 * email…" for ~1.4s, then the text). Once drafted, the AI chips (Proofread, Rewrite, Concise, Friendly,
 * Professional) rewrite it the same way. Copy Email and Send Email stay off until there is a draft.
 *
 * Opened by the Valuation dialog's "Start Onboarding Email" button and by "Onboarding Email" in its Actions
 * dropdown.
 *
 * PROTOTYPE: the email is assembled in the browser and nothing is sent. The link is the portal's responder
 * view plus a token (the real one is a magic link), as in the portal.
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  AiOutline, Button, Checkbox, Chip, Icon, Modal, Overline, SelectMenu, SelectMenuOption, Text, Typography, color, glyphs, radius, space, zIndex,
} from '@scalar/design-system';
import { user, type Company } from '../../../data/fixtures.js';
import { routes } from '../../../routes.js';
import { requestTemplates, type TemplateRequest } from '../../p10-company-documents/data.js';
import { CATEGORIES } from '../../p10-company-documents/requestData.js';
import { responseTypeLabel } from '../request-portal/model.js';
import { newToken } from '../request-portal/store.js';
import { useDismiss } from '../../p04-waterfalls/useDismiss.js';

export interface OnboardingRecipient { name: string; email: string }
export interface OnboardingCounts { documents: number; questions: number }

/* ---- the requests, as the portal's builder holds them ---- */

/** A template request with the number the builder gives it: category order, then its place among the included ones. */
interface Row { key: string; request: TemplateRequest }

const FILE_TYPES = ['file', 'template_file'];
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const rowsOf = (templateId: string): Row[] =>
  (requestTemplates.find((t) => t.id === templateId)?.requests ?? []).map((request, i) => ({ key: `${templateId}:${i}`, request }));
const countsOf = (rows: Row[]): OnboardingCounts => ({
  documents: rows.filter((r) => FILE_TYPES.includes(r.request.responseType)).length,
  questions: rows.filter((r) => !FILE_TYPES.includes(r.request.responseType)).length,
});

/** The included rows by category, numbered the way the builder numbers them (`1.1`, `1.2`, `2.1`…). */
function grouped(rows: Row[], included: Set<string>) {
  return CATEGORIES.map((c) => {
    let n = 0;
    const items = rows.filter((r) => r.request.categoryId === c.id && included.has(r.key)).map((r) => ({ ...r, num: `${c.order}.${++n}` }));
    return { category: c, items };
  }).filter((g) => g.items.length);
}

/* ---- the draft ---- */

type Tone = 'draft' | 'proofread' | 'rewrite' | 'concise' | 'friendly' | 'professional';
const TONES: { tone: Exclude<Tone, 'draft'>; label: string }[] = [
  { tone: 'proofread', label: 'Proofread' },
  { tone: 'rewrite', label: 'Rewrite' },
  { tone: 'concise', label: 'Concise' },
  { tone: 'friendly', label: 'Friendly' },
  { tone: 'professional', label: 'Professional' },
];
/** The AI step: as in the portal, the email appears after Scalar AI has "written" it. */
const WRITING_MS = 1400;

interface Draft { greeting: string; lead: string; groups: { title: string; lines: string[] }[]; closing: string }

function draftFor(tone: Tone, first: string, rows: Row[], included: Set<string>, link: string): Draft {
  const withType = tone !== 'concise';
  const groups = grouped(rows, included).map((g) => ({
    title: `${g.category.order}. ${g.category.name}`,
    lines: g.items.map((i) => `${i.num}  ${i.request.title}${withType ? ` (${responseTypeLabel[i.request.responseType]})` : ''}`),
  }));
  const total = groups.reduce((n, g) => n + g.lines.length, 0);
  const asked = `${plural(total, 'request')}`;
  switch (tone) {
    case 'concise':
      return { greeting: `Hello ${first},`, lead: `To start the valuation we need ${asked}:`, groups, closing: `Answer and upload here: ${link}` };
    case 'friendly':
      return {
        greeting: `Hi ${first},`, lead: `Hope you’re doing well! I went through what we already have, and we still need ${asked} from you:`, groups,
        closing: `Whenever you have a moment, you can answer and upload everything here: ${link}`,
      };
    case 'professional':
      return {
        greeting: `Dear ${first},`, lead: `Following our review of the existing documents and information, please provide the ${asked} below.`, groups,
        closing: `Kindly respond through our secure request portal at your earliest convenience: ${link}`,
      };
    case 'rewrite':
      return {
        greeting: `Hello ${first},`, lead: `Based on what we already have on file, these ${asked} are still missing:`, groups,
        closing: `You can answer and upload them in our secure request portal: ${link}`,
      };
    default: // draft · proofread
      return {
        greeting: `Hello ${first},`, lead: `I’ve reviewed the existing documents and information, and we have ${asked} for you. Please answer or upload each one.`, groups,
        closing: `Answer and upload here: ${link}`,
      };
  }
}
const asText = (subject: string, d: Draft, sender: string) => [
  `Subject: ${subject}`, '', d.greeting, '', d.lead, '',
  ...d.groups.flatMap((g) => [g.title, ...g.lines.map((l) => `  ${l}`), '']),
  d.closing, '', `Thank you,\n${sender}`,
].join('\n');

const fmt = (iso: string) => { const [y, m, d] = iso.split('-'); return `${m}/${d}/${y}`; };

/** PROTOTYPE: the recipient's link is the portal's responder view plus their token. */
const linkFor = (company: Company, token: string) => {
  const q = new URLSearchParams({ state: 'default', scenario: 'scalar-company', viewer: 'responder', link: 'active', controls: 'off', invite: token });
  return `${window.location.origin}${window.location.pathname}#${routes.prototypes.requestPortal(`${company.id}-request`)}?${q.toString()}`;
};

/** What Scalar AI read to write it (illustrative: the prototype has no notes or mailbox to parse). */
const INPUTS = 'Inputs: 1 note found on Company, 2 notes found on Valuation, 3 recent emails parsed, 5 docs in Company Docs';

async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); } catch { /* the sender can still send the email from here */ }
}

export function OnboardingEmailDialog({ company, recipients, onClose, onSent, dueDate }: {
  company: Company;
  recipients: OnboardingRecipient[];
  onClose: () => void;
  /** The onboarding went out: sent from here, or copied for the sender to send themselves. `counts` is what it asks for. */
  onSent: (how: 'email' | 'link', recipient: string, counts: OnboardingCounts) => void;
  /** ISO date the client should answer by, for the subject. */
  dueDate: string;
}) {
  const [token] = useState(newToken);
  const [who, setWho] = useState(recipients[0]!.email);
  const [templateId, setTemplateId] = useState(requestTemplates[0]!.id);
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set());
  // Every category starts collapsed; the header's chevron opens it.
  const [open, setOpen] = useState<Set<number | string>>(() => new Set());
  const [phase, setPhase] = useState<'empty' | 'writing' | 'drafted'>('empty');
  const [tone, setTone] = useState<Tone>('draft');
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const to = recipients.find((r) => r.email === who) ?? recipients[0]!;
  const rows = rowsOf(templateId);
  const included = new Set(rows.filter((r) => !excluded.has(r.key)).map((r) => r.key));
  const chosen = rows.filter((r) => included.has(r.key));
  const counts = countsOf(chosen);
  const first = to.name.split(' ')[0] ?? to.name;
  const subject = `${company.name}: onboarding requests due ${fmt(dueDate)}`;
  const draft = draftFor(tone, first, rows, included, `app.scalar.io/documents/requests/${company.id}/…`);
  const text = asText(subject, draftFor(tone, first, rows, included, linkFor(company, token)), user.name);
  const ready = phase === 'drafted' && chosen.length > 0;

  const write = (next: Tone) => {
    window.clearTimeout(timer.current);
    setTone(next);
    setPhase('writing');
    timer.current = window.setTimeout(() => setPhase('drafted'), WRITING_MS);
  };
  // As in the builder: a template sets the requests and every row starts included.
  const pickTemplate = (id: string) => { setTemplateId(id); setExcluded(new Set()); };
  const setIncluded = (keys: string[], on: boolean) => setExcluded((cur) => {
    const next = new Set(cur);
    keys.forEach((k) => (on ? next.delete(k) : next.add(k)));
    return next;
  });

  const copyEmail = async () => { await copyText(text); onSent('link', to.name, counts); };

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title="Draft Onboarding Email"
      textClose
      className="scalar-email-draft"
      footer={(
        <>
          <Button variant="secondary" disabled={!ready} onClick={() => void copyEmail()}>Copy Email</Button>
          <Button variant="primary" disabled={!ready} onClick={() => onSent('email', to.name, counts)}>Send Email</Button>
        </>
      )}
    >
      <div style={{ display: 'grid', gridTemplateColumns: '5fr 6fr', gap: space.l, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: space.m }}>
          <MenuSelect label="Onboarding Contact" value={who} onChange={setWho}
            options={recipients.map((r) => ({ value: r.email, label: `${r.name} <${r.email}>` }))} />
          <MenuSelect label="Template" value={templateId} onChange={pickTemplate}
            helperText="Sets the requests; every row starts included."
            options={requestTemplates.map((t) => ({ value: t.id, label: `${t.name} (${plural(t.requests.length, 'request')})` }))} />
          <ul aria-label="Requests to ask for" style={{ margin: 0, padding: 0, border: `1px solid ${color.stroke.subtle}`, borderRadius: radius.s, background: color.bg.surface, overflow: 'hidden' }}>
            {CATEGORIES.map((c) => {
              const items = rows.filter((r) => r.request.categoryId === c.id);
              if (!items.length) return null;
              const on = items.filter((r) => included.has(r.key)).length;
              let n = 0;
              const isOpen = open.has(c.id);
              return [
                <li key={`h-${c.id}`} style={{ listStyle: 'none', display: 'flex', alignItems: 'center', gap: space.s, padding: `${space.s} ${space.m} ${space.xs}`, background: color.bg.subtle, borderBottom: `1px solid ${color.stroke.divider}` }}>
                  <Checkbox size="s" checked={on === items.length} indeterminate={on > 0 && on < items.length}
                    aria-label={`Include every request in ${c.name}`} onChange={() => setIncluded(items.map((r) => r.key), on < items.length)} />
                  <button type="button" aria-expanded={isOpen} aria-label={`${c.order}. ${c.name}, ${on} of ${items.length} included`}
                    onClick={() => setOpen((cur) => { const next = new Set(cur); if (next.has(c.id)) next.delete(c.id); else next.add(c.id); return next; })}
                    style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: space.s, padding: 0, border: 0, background: 'none', cursor: 'pointer', font: 'inherit', textAlign: 'left' }}>
                    <Overline>{`${c.order}. ${c.name}`}</Overline>
                    <Text as="span" step="s" tone="secondary">{`${on} of ${items.length} included`}</Text>
                    <span style={{ marginLeft: 'auto', display: 'inline-flex' }}>
                      <Icon size="s" tone="secondary" className={isOpen ? 'scalar-rotate-180' : undefined}><glyphs.ChevronDown /></Icon>
                    </span>
                  </button>
                </li>,
                ...items.map((r) => {
                  const isOn = included.has(r.key);
                  const num = isOn ? `${c.order}.${++n}` : '—';
                  if (!isOpen) return null;
                  return (
                    <li key={r.key} style={{ listStyle: 'none', display: 'grid', gridTemplateColumns: 'auto auto minmax(0, 1fr) auto', alignItems: 'start', gap: space.s, padding: `${space.s} ${space.m}`, borderBottom: `1px solid ${color.stroke.divider}`, background: isOn ? undefined : color.bg.subtle }}>
                      <Checkbox size="s" checked={isOn} aria-label={`Include ${r.request.title}`} onChange={(e) => setIncluded([r.key], e.currentTarget.checked)} />
                      <Text as="span" step="m" weight="semiBold" tone={isOn ? 'secondary' : 'tertiary'} style={{ minWidth: space['2xl'], fontVariantNumeric: 'tabular-nums' }}>{num}</Text>
                      <Text as="span" step="m" tone={isOn ? 'primary' : 'tertiary'}>{r.request.title}</Text>
                      <Text as="span" step="s" tone="tertiary">{responseTypeLabel[r.request.responseType]}</Text>
                    </li>
                  );
                }),
              ];
            })}
          </ul>
        </div>

        <div style={{ position: 'sticky', top: 0, display: 'flex', flexDirection: 'column', gap: space.m, alignItems: 'flex-start', minWidth: 0 }}>
          <Chip styleVariant="ai" onClick={() => { if (phase !== 'writing' && chosen.length > 0) write('draft'); }}>Draft Onboarding Email</Chip>
          <Text as="p" step="s" tone="tertiary" style={{ margin: 0 }}>{INPUTS}</Text>

          {phase === 'empty' && <Text as="p" step="m" style={{ margin: 0 }}>{chosen.length ? 'Select “Draft Onboarding Email”' : 'Include at least one request to draft the email.'}</Text>}

          {phase === 'writing' && (
            <AiOutline active style={{ borderRadius: radius.s, alignSelf: 'stretch' }}>
              <div role="status" style={{ display: 'flex', alignItems: 'center', gap: space.s, padding: space.l }}>
                <Icon size="s" tone="ai"><glyphs.AiMark /></Icon>
                <Text step="m">Scalar AI is writing the email…</Text>
              </div>
            </AiOutline>
          )}

          {phase === 'drafted' && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: space.xs }}>
                <Typography variant="heading" step="s" weight="semiBold" tone="ai" as="span">SUGGESTED EMAIL PREVIEW</Typography>
                {TONES.map((t) => <Chip key={t.tone} styleVariant="ai" onClick={() => write(t.tone)}>{t.label}</Chip>)}
              </div>
              <div aria-label="Suggested email" style={{ display: 'flex', flexDirection: 'column', gap: space.m }}>
                <Text as="p" step="m" style={{ margin: 0 }}>{draft.greeting}</Text>
                <Text as="p" step="m" style={{ margin: 0 }}>{draft.lead}</Text>
                {draft.groups.length ? draft.groups.map((g) => (
                  <div key={g.title}>
                    <Text as="p" step="m" weight="semiBold" style={{ margin: 0 }}>{g.title}</Text>
                    {g.lines.map((line) => <Text as="p" key={line} step="m" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{line}</Text>)}
                  </div>
                )) : <Text as="p" step="m" tone="tertiary" style={{ margin: 0 }}>No requests included.</Text>}
                <Text as="p" step="m" style={{ margin: 0 }}>{draft.closing}</Text>
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

/**
 * A Floating Label select whose list is the design system's `SelectMenu`, not the
 * browser's. The whole field is one button, so the text and the chevron both open it
 * (↓ opens it from the keyboard); Esc or a click outside closes it.
 */
function MenuSelect({ label, value, options, onChange, helperText }: {
  label: string;
  value: string;
  options: readonly { value: string; label: ReactNode }[];
  onChange: (value: string) => void;
  helperText?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const close = useCallback(() => { setOpen(false); trigger.current?.focus(); }, []);
  useDismiss(wrap, open, close);
  useEffect(() => { if (open) menu.current?.focus(); }, [open]);
  const current = options.find((o) => o.value === value);
  return (
    <div ref={wrap} className="scalar-floating scalar-floating--select">
      <div className="scalar-floating__box">
        <button
          ref={trigger}
          type="button"
          className="scalar-floating__control scalar-floating__control--menu"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          aria-label={`${label}: ${typeof current?.label === 'string' ? current.label : ''}`}
          onClick={() => setOpen((o) => !o)}
          onKeyDown={(e) => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); setOpen(true); } }}
        >
          {current?.label}
        </button>
        <span aria-hidden="true" className="scalar-floating__label">{label}</span>
        <Icon size="s" tone="inherit" className={open ? 'scalar-floating__adornment scalar-rotate-180' : 'scalar-floating__adornment'}><glyphs.ChevronDown /></Icon>
      {open && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: zIndex.overlay, marginTop: space.xs }}>
          <SelectMenu ref={menu} id={menuId} label={label} onEscape={close}>
            {options.map((o) => (
              <SelectMenuOption key={o.value} selected={o.value === value} onSelect={() => { onChange(o.value); close(); }}>
                {o.label}
              </SelectMenuOption>
            ))}
          </SelectMenu>
        </div>
      )}
      </div>
      {helperText && <div className="scalar-floating__helper">{helperText}</div>}
    </div>
  );
}
