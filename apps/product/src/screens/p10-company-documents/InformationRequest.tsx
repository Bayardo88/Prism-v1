/**
 * Information Request — the request builder. The same layout as Requests (and
 * the Unified Request Portal): categories on the left, one numbered list on the
 * right. The analyst writes each request, picks how it is answered, chooses who
 * receives it and when it is due, and saves. Saving adds the requests to the
 * company's Requests list as Pending, numbered after what was already sent.
 *
 * Opened from "Info Request" on Company · Requests,
 * from Firm Valuations and from the Workspace drawer's "Request new document".
 * The company's three navigation tiers stay. Tier 3 ends with the count of new
 * requests since the last save, Preview recipient page, copy portal link,
 * Cancel and the split save: "Save & Send Email", or "Save (no email)" from
 * its menu (recipients are needed only for the email).
 *
 * State `edit` — "Edit Requests" on a company that already has requests — opens
 * the builder on the list already sent. An answered request is locked (its
 * wording and answer read-only); the analyst can only hide it from the client,
 * or show it again. A pending one can be reworded or removed. New requests are
 * added per category or from a template, and are numbered after the last one
 * sent. Nothing changes until a save.
 *
 * The first field is the Template (Standard valuation request, the company's
 * last request, Blank, or a saved template): it sets the requests and the
 * introduction. Switching after edits asks first — Replace or Add to current
 * (merged by category, skipping requests whose wording already exists).
 * Recipients and the due date never change with the template. The saved
 * templates are the firm's (Request Templates, in the user menu).
 *
 * Figma: 10 · Company · Documents & Requests → Information Request (2 frames);
 * layout from the Unified Request Portal prototype.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Alert, Button, ButtonIcon, Chip, ComboboxPanel, ContextMenu, FormField, Heading, Icon, Input, MenuItem, Modal, Overline,
  SelectMenu, SelectMenuOption, SplitButton, SubmenuItem, Text, Textarea, Toast, ToastViewport, color, icons, radius, space, zIndex,
} from '@scalar/design-system';
import type { ScreenProps } from '../../types.js';
import { navigate } from '../../router.js';
import { routes } from '../../routes.js';
import { companyById } from '../../data/fixtures.js';
import { CompanyLayout } from '../../shell/CompanyLayout.js';
import { useDismiss } from '../p04-waterfalls/useDismiss.js';
import { REQUEST_META } from '../prototypes/request-portal/fixtures.js';
import { byNumber, formatDay, requestNumber, responseTypeLabel, type Category, type InformationRequest as SentRequest } from '../prototypes/request-portal/model.js';
import { DueDateDialog } from '../prototypes/request-portal/PortalModals.js';
import { answerSummary } from '../prototypes/request-portal/RequestRow.js';
import { peekDueDate, peekRequests } from '../prototypes/request-portal/store.js';
import { loadTemplates } from '../prototypes/request-templates/templatesStore.js';
import { CompanyActionsButton, DocumentsSubNav } from './shared.js';
import { responsibles, type RequestTemplate } from './data.js';
import {
  BUILDER_TYPES, CATEGORIES as STANDARD_CATEGORIES, MIN_OPTIONS, companyCategories, fewOptions, lastSentTemplate, withType, loadMeta, recipientsFor, requestsKey, requestsSeed, saveRequestEdits, seedDueDate,
  sendInformationRequest, type DraftRequest,
} from './requestData.js';
import { PortalLinkTools } from './RequestActions.js';
import { SENT_NOTE_KEY } from './Requests.js';

const fmt = (iso: string) => { const [y, m, d] = iso.split('-'); return `${m}/${d}/${y}`; };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** The company's contacts: the respondent on file first, then everyone in the Figma picker (one entry per name). */
const CONTACTS = [...new Set([REQUEST_META.respondent, ...responsibles.map((r) => r.name)])];

let keySeq = 0;
const newKey = () => `d${++keySeq}`;

type Draftable = Omit<DraftRequest, 'key'>;
const withKeys = (rs: Draftable[]) => rs.map((d) => ({ ...d, key: newKey() }));
const introText = (t: { introduction: string[] }) => t.introduction.join('\n\n').replace('{sender}', 'Scalar');
/** What counts as an edit: the requests (wording, type, category) and the introduction. */
const snapshot = (drafts: DraftRequest[], intro: string) =>
  JSON.stringify([drafts.map((d) => [d.categoryId, d.title, d.responseType, d.options]), intro]);
const BLANK: RequestTemplate = { id: 'blank', name: 'Blank', updatedAt: '', introduction: [], requests: [] };
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** Edit Requests: a request with an answer, a file or a status is locked. */
const isAnswered = (r: SentRequest) => r.status !== 'pending' || answerSummary(r) !== null;
const templateNote = (t: RequestTemplate) =>
  `${plural(t.requests.length, 'request')}${t.updatedAt ? ` · ${t.id === 'last' ? 'sent' : 'edited'} ${formatDay(t.updatedAt)}` : ''}`;

/**
 * The template field: a read-only field whose value is the chosen template, and whose
 * chevron (or the field itself) opens the templates as a `SelectMenu`.
 */
function TemplatePicker({ templates, value, placeholder, onPick }: {
  templates: RequestTemplate[];
  /** The template in force; none while the field only adds (Edit Requests). */
  value?: string;
  placeholder?: string;
  onPick: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(panelRef, open, close);
  const current = templates.find((t) => t.id === value);
  return (
    <div style={{ position: 'relative' }} data-popover-trigger="">
      <Input
        readOnly
        placeholder={placeholder}
        value={current ? `${current.name} — ${templateNote(current)}` : ''}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); } }}
        trailingIcon={
          <ButtonIcon variant="tertiary" size="xs" tabIndex={-1} label={open ? 'Hide templates' : 'Show templates'} onClick={() => setOpen((o) => !o)}
            icon={<Icon size="s" tone="secondary">{open ? <icons.KeyboardArrowUp /> : <icons.KeyboardArrowDown />}</Icon>} />
        }
      />
      {open && (
        <div ref={panelRef} style={{ position: 'absolute', top: '100%', left: 0, zIndex: zIndex.overlay, marginTop: space.xs }}>
          <SelectMenu label="Templates" onEscape={close}>
            {templates.map((t) => (
              <SelectMenuOption key={t.id} selected={t.id === value} description={templateNote(t)} onSelect={() => { onPick(t.id); close(); }}>
                {t.name}
              </SelectMenuOption>
            ))}
          </SelectMenu>
        </div>
      )}
    </div>
  );
}

/**
 * Multiple Options: the options the responder picks from, as many as apply. Sits under the request's wording
 * in every builder (new request, Edit Requests, Request Templates).
 */
export function OptionsEditor({ label, options, short, onChange }: {
  /** The request, for the fields' names ("Request 2.3"). */
  label: string;
  options: string[];
  /** Fewer than two written options, after a save was tried. */
  short: boolean;
  onChange: (options: string[]) => void;
}) {
  const focusAt = useRef<number | null>(null);
  const add = () => { focusAt.current = options.length; onChange([...options, '']); };
  return (
    <div role="group" aria-label={`Options for ${label}`} style={{ display: 'flex', flexDirection: 'column', gap: space.xs, paddingTop: space.xs }}>
      <Text as="span" step="s" tone={short ? 'negative' : 'secondary'}>
        {short ? `Write at least ${MIN_OPTIONS} options.` : 'Options. The responder can select as many as apply.'}
      </Text>
      {options.map((o, i) => (
        // Options have no id until saved; position is their identity here.
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: space.s }}>
          <Icon size="s" tone="disabled"><icons.CheckBoxOutlineBlank /></Icon>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Input
              aria-label={`Option ${i + 1} for ${label}`}
              placeholder={`Option ${i + 1}`}
              value={o}
              ref={(el) => { if (el && focusAt.current === i) { el.focus(); focusAt.current = null; } }}
              onChange={(e) => onChange(options.map((x, j) => (j === i ? e.target.value : x)))}
              // Enter adds the next option below the last one.
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); if (i === options.length - 1) add(); } }}
            />
          </div>
          <ButtonIcon variant="tertiary" size="s" label={`Remove option ${i + 1}`} disabled={options.length <= MIN_OPTIONS}
            onClick={() => onChange(options.filter((_, j) => j !== i))} icon={<Icon size="s" tone="inherit"><icons.Close /></Icon>} />
        </div>
      ))}
      <div>
        <Button variant="tertiary" size="s" leadingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>} onClick={add}>Add option</Button>
      </div>
    </div>
  );
}

/** How a request is answered: the same field and menu as the template picker, one per request row. */
export function TypePicker({ label, value, onPick }: { label: string; value: DraftRequest['responseType']; onPick: (t: DraftRequest['responseType']) => void }) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(panelRef, open, close);
  // On a row near the foot of the list the menu opens below the fold: bring it into view.
  useEffect(() => { if (open) panelRef.current?.scrollIntoView({ block: 'nearest' }); }, [open]);
  return (
    <div style={{ position: 'relative' }} data-popover-trigger="">
      <Input
        readOnly
        aria-label={label}
        value={responseTypeLabel[value]}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); } }}
        trailingIcon={
          <ButtonIcon variant="tertiary" size="xs" tabIndex={-1} label={open ? 'Hide request types' : 'Show request types'} onClick={() => setOpen((o) => !o)}
            icon={<Icon size="s" tone="secondary">{open ? <icons.KeyboardArrowUp /> : <icons.KeyboardArrowDown />}</Icon>} />
        }
      />
      {open && (
        <div ref={panelRef} style={{ position: 'absolute', top: '100%', right: 0, zIndex: zIndex.overlay, marginTop: space.xs }}>
          <SelectMenu label={label} onEscape={close}>
            {BUILDER_TYPES.map((t) => (
              <SelectMenuOption key={t} selected={t === value} onSelect={() => { onPick(t); close(); }}>
                {responseTypeLabel[t]}
              </SelectMenuOption>
            ))}
          </SelectMenu>
        </div>
      )}
    </div>
  );
}

const catOrder = (id: string) => STANDARD_CATEGORIES.find((c) => c.id === id)?.order ?? 99;

/**
 * A template's own categories, fitted to this request: one whose name is already here reuses that
 * category, any other is added with the next free number. Returns the requests re-filed, and the new categories.
 */
function adopt(t: RequestTemplate, have: readonly Category[]): { requests: Draftable[]; cats: Category[] } {
  const cats: Category[] = [];
  const remap = new Map<string, string>();
  let last = Math.max(0, ...have.map((c) => c.order));
  for (const c of t.categories ?? []) {
    if (!t.requests.some((r) => r.categoryId === c.id) || have.some((h) => h.id === c.id)) continue;
    const twin = have.find((h) => h.name.trim().toLowerCase() === c.name.trim().toLowerCase());
    if (twin) remap.set(c.id, twin.id);
    else cats.push({ ...c, order: ++last });
  }
  return { requests: t.requests.map((r) => ({ ...r, categoryId: remap.get(r.categoryId) ?? r.categoryId })), cats };
}

/** Add a template's requests to the current ones, by category, skipping wording that already exists. */
function mergeInto(current: DraftRequest[], adding: Draftable[]): DraftRequest[] {
  const seen = new Set(current.map((d) => d.title.trim().toLowerCase()));
  const fresh = adding.filter((d) => !seen.has(d.title.trim().toLowerCase()));
  return [...current, ...withKeys(fresh)].map((d, i) => ({ d, i }))
    .sort((a, b) => catOrder(a.d.categoryId) - catOrder(b.d.categoryId) || a.i - b.i).map((x) => x.d);
}

export function InformationRequest({ state, params }: ScreenProps) {
  const company = companyById(params.companyId);
  // Edit Requests: the list already sent, in number order. Empty in a new request.
  const existing = useMemo(
    () => (state === 'edit' ? peekRequests(requestsKey(company.id), requestsSeed(company.id)).filter((r) => !r.parentId).sort(byNumber) : []),
    [company.id, state],
  );
  const editing = existing.length > 0;
  // The firm's saved templates; a new request also offers the company's last request and Blank.
  const templates = useMemo<RequestTemplate[]>(() => {
    const saved = loadTemplates();
    if (editing) return saved;
    const last = lastSentTemplate(company.id);
    return [
      ...(last.requests.length ? [{ id: 'last', name: 'Last request sent to this company', updatedAt: last.sentAt ?? '', introduction: last.introduction, requests: last.requests }] : []),
      BLANK,
      ...saved,
    ];
  }, [company.id, editing]);
  const initial = templates.find((t) => t.id === 'standard') ?? templates.find((t) => t.id !== 'last' && t.id !== 'blank') ?? BLANK;
  const [templateId, setTemplateId] = useState(initial.id);
  const [switchTo, setSwitchTo] = useState<RequestTemplate | null>(null);
  // Edit Requests starts with no new request; a new request starts from the template.
  const [start] = useState(() => adopt(editing ? BLANK : initial, companyCategories(company.id)));
  const [drafts, setDrafts] = useState<DraftRequest[]>(() => withKeys(start.requests));
  const [category, setCategory] = useState<string>('all');
  // Categories: the standard ones, the company's own, then any added here or brought by a template
  // (kept on save once a request is filed under them).
  const [newCats, setNewCats] = useState<Category[]>(start.cats);
  const CATEGORIES = useMemo(() => [...companyCategories(company.id), ...newCats], [company.id, newCats]);
  const [naming, setNaming] = useState<{ value: string; error?: string } | null>(null);
  const addCategory = () => {
    if (!naming) return;
    const name = naming.value.trim();
    if (!name) { setNaming(null); return; }
    if (CATEGORIES.some((c) => c.name.trim().toLowerCase() === name.toLowerCase())) {
      setNaming({ ...naming, error: `There is already a category called ${name}.` });
      return;
    }
    const id = `c-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    // Numbered after every number in use; saved numbers never move.
    setNewCats((all) => [...all, { id, order: Math.max(0, ...CATEGORIES.map((c) => c.order)) + 1, name }]);
    // Open it, so "Add request to …" is right there.
    setCategory(id);
    setNaming(null);
  };
  const [recipients, setRecipients] = useState<string[]>(() => (editing ? recipientsFor(company.id) : []));
  const [pickerOpen, setPickerOpen] = useState(state === 'responsible-picker');
  const [query, setQuery] = useState('');
  const [dueDate, setDueDate] = useState(() => (editing ? peekDueDate(requestsKey(company.id), requestsSeed(company.id)) : seedDueDate()));
  const [dueOpen, setDueOpen] = useState(false);
  const [intro, setIntro] = useState(() => (editing ? introText(loadMeta(company.id)) : introText(initial)));
  const [baseline, setBaseline] = useState(() => snapshot(drafts, intro));
  const edited = snapshot(drafts, intro) !== baseline;
  /* ---- Edit Requests: what changes on the list already sent ---- */
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const kept = existing.filter((r) => !gone.has(r.id));
  const isHidden = (r: SentRequest) => hidden[r.id] ?? !!r.hidden;
  const [saveMenu, setSaveMenu] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; tone: 'positive' | 'negative' | 'info'; text: string }[]>([]);
  const notify = (tone: 'positive' | 'negative' | 'info', text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, tone, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  };

  /** A template's requests, with the categories it brings added to this request's list. */
  const take = (t: RequestTemplate) => {
    const a = adopt(t, CATEGORIES);
    if (a.cats.length) setNewCats((all) => [...all, ...a.cats]);
    return a.requests;
  };
  const applyTemplate = (t: RequestTemplate) => {
    const next = withKeys(take(t));
    const text = introText(t);
    setDrafts(next); setIntro(text); setBaseline(snapshot(next, text)); setTemplateId(t.id); setCategory('all'); setSwitchTo(null);
  };
  const addTemplate = (t: RequestTemplate) => { const rs = take(t); setDrafts((cur) => mergeInto(cur, rs)); setTemplateId(t.id); setSwitchTo(null); };
  const pickTemplate = (id: string) => {
    const t = templates.find((x) => x.id === id);
    if (!t || id === templateId) return;
    if (edited) setSwitchTo(t); else applyTemplate(t);
  };
  /** Edit Requests: add a template's requests, skipping wording already sent or already added. */
  const addFromTemplate = (id: string) => {
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    const sent = new Set(existing.map((r) => r.title.trim().toLowerCase()));
    const before = drafts.length;
    const next = mergeInto(drafts, take(t).filter((d) => !sent.has(d.title.trim().toLowerCase())));
    setDrafts(next);
    const added = next.length - before;
    notify('info', added
      ? `${plural(added, 'request')} added from ‘${t.name}’.${added < t.requests.length ? ` ${t.requests.length - added} already on the list.` : ''}`
      : `Every request in ‘${t.name}’ is already on the list.`);
  };
  /** Which save was tried last: the email needs recipients, a plain save does not. */
  const [tried, setTried] = useState<'email' | 'save' | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const focusKey = useRef<string | null>(null);
  const closePicker = useCallback(() => setPickerOpen(false), []);
  useDismiss(panelRef, pickerOpen, closePicker);

  const blank = drafts.filter((d) => !d.title.trim()).length
    + kept.filter((r) => !isAnswered(r) && !(titles[r.id] ?? r.title).trim()).length;
  const short = drafts.filter(fewOptions).length;
  const problemsFor = (email: boolean) => [
    email && !recipients.length && 'Choose at least one person to email, or use Save (no email).',
    !editing && !drafts.length && 'Add at least one request.',
    blank > 0 && `${blank} request${blank === 1 ? ' has' : 's have'} no wording. Write it or remove ${blank === 1 ? 'it' : 'them'}.`,
    short > 0 && `${short} Multiple Options request${short === 1 ? ' needs' : 's need'} at least ${MIN_OPTIONS} options.`,
  ].filter((p): p is string => !!p);
  const problems = tried ? problemsFor(tried === 'email') : [];

  const back = () => navigate(routes.company.requests(company.id));
  const save = (email: boolean) => {
    setSaveMenu(false);
    setTried(email ? 'email' : 'save');
    if (problemsFor(email).length) return;
    const paragraphs = intro.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    const mailed = email ? `Email sent to ${recipients.join(', ')}.` : 'No email was sent: copy the portal link or draft the email from here.';
    let note: string;
    if (editing) {
      const reworded = kept.filter((r) => titles[r.id] !== undefined && titles[r.id]!.trim() !== r.title).length;
      const nowHidden = kept.filter((r) => isHidden(r) && !r.hidden).length;
      const nowShown = kept.filter((r) => !isHidden(r) && r.hidden).length;
      const n = saveRequestEdits(
        company.id, { titles, removed: [...gone], hidden, added: drafts },
        recipients.length ? recipients : recipientsFor(company.id), dueDate, paragraphs, newCats,
      );
      const parts = [
        n > 0 && `${plural(n, 'new request')}`,
        reworded > 0 && `${reworded} reworded`,
        gone.size > 0 && `${gone.size} removed`,
        nowHidden > 0 && `${nowHidden} hidden from the client`,
        nowShown > 0 && `${nowShown} shown to the client again`,
      ].filter((x): x is string => !!x);
      note = `${parts.length ? `${parts.join(', ')}.` : 'No request changed.'} Due ${fmt(dueDate)}. ${mailed}`;
    } else {
      const n = sendInformationRequest(company.id, drafts, recipients, dueDate, paragraphs, newCats);
      note = `${plural(n, 'request')} saved, due ${fmt(dueDate)}. They show as Pending until each one is answered. ${mailed}`;
    }
    try { window.sessionStorage.setItem(SENT_NOTE_KEY, note); } catch { /* storage blocked: the list still shows them */ }
    back();
  };

  const update = (key: string, patch: Partial<DraftRequest>) => setDrafts((all) => all.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const remove = (key: string) => setDrafts((all) => all.filter((d) => d.key !== key));
  const add = (categoryId: string) => {
    const key = newKey();
    focusKey.current = key;
    setDrafts((all) => {
      // Keep the list in category order: a new request goes after the last one of its category.
      const at = all.map((d) => d.categoryId).lastIndexOf(categoryId);
      const order = CATEGORIES.find((c) => c.id === categoryId)!.order;
      const idx = at >= 0 ? at + 1 : all.findIndex((d) => CATEGORIES.find((c) => c.id === d.categoryId)!.order > order);
      const next = [...all];
      next.splice(idx < 0 ? all.length : idx, 0, { key, categoryId, title: '', responseType: 'file' });
      return next;
    });
  };
  const addRecipient = (name: string) => { if (name && !recipients.includes(name)) setRecipients((r) => [...r, name]); };

  const inCategory = (id: string) => kept.filter((r) => r.categoryId === id).length + drafts.filter((d) => d.categoryId === id).length;
  const shownCategories = CATEGORIES.filter((c) => (category === 'all' ? inCategory(c.id) > 0 : c.id === category));
  const listed = kept.length + drafts.length;
  const typed = query.trim();
  const pickerItems = [
    ...CONTACTS.filter((n) => n.toLowerCase().includes(typed.toLowerCase())).map((n) => ({ value: n, label: n })),
    ...(EMAIL.test(typed) && !CONTACTS.includes(typed) ? [{ value: typed, label: `Send to ${typed}` }] : []),
  ];

  // The name field takes focus when Add category opens it.
  const nameRef = useRef<HTMLInputElement>(null);
  const namingOpen = naming !== null;
  useEffect(() => { if (namingOpen) nameRef.current?.focus(); }, [namingOpen]);

  /* ---- left column: categories ---- */
  const aside = (
    <aside style={{ alignSelf: 'start', border: `1px solid ${color.stroke.default}`, borderRadius: radius.s, background: color.bg.surface }}>
      <nav aria-label="Categories" style={{ display: 'flex', flexDirection: 'column', gap: space['2xs'], padding: space.s }}>
        <Overline as="h2" style={{ padding: `${space.xs} ${space.s}` }}>Categories</Overline>
        <SubmenuItem current={category === 'all'} onClick={() => setCategory('all')}>
          <span style={{ display: 'flex', justifyContent: 'space-between', gap: space.s, width: '100%' }}>
            <span>All requests</span><Text as="span" step="s" tone="secondary">{listed}</Text>
          </span>
        </SubmenuItem>
        {CATEGORIES.map((c) => {
          const n = inCategory(c.id);
          return (
            <SubmenuItem key={c.id} current={category === c.id} onClick={() => setCategory(c.id)}>
              <span style={{ display: 'flex', justifyContent: 'space-between', gap: space.s, width: '100%' }}>
                <span style={{ whiteSpace: 'nowrap' }}>{c.order}. {c.name}</span>
                <Text as="span" step="s" tone="secondary">{n}</Text>
              </span>
            </SubmenuItem>
          );
        })}
        {/* New categories are added here, at the foot of the list. */}
        <div style={{ padding: `${space.xs} ${space.s}`, borderTop: `1px solid ${color.stroke.divider}`, marginTop: space.xs }}>
          {naming ? (
            <FormField state={naming.error ? 'error' : undefined} helperText={naming.error ?? 'Enter adds it. Esc cancels.'}>
              <Input
                ref={nameRef}
                aria-label="New category name"
                placeholder="Category name"
                value={naming.value}
                onChange={(e) => setNaming({ value: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); addCategory(); }
                  if (e.key === 'Escape') { e.stopPropagation(); setNaming(null); }
                }}
                onBlur={() => { if (!naming.value.trim()) setNaming(null); }}
              />
            </FormField>
          ) : (
            <Button variant="tertiary" size="s" leadingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>} onClick={() => setNaming({ value: '' })}>
              Add category
            </Button>
          )}
        </div>
      </nav>
    </aside>
  );

  /* ---- who, when, and the introduction ---- */
  const sendTo = (
    <section aria-labelledby="ir-send-to" style={{ display: 'flex', flexDirection: 'column', gap: space.m, padding: space.m, borderBottom: `1px solid ${color.stroke.divider}` }}>
      {/* Set-up first: the template decides the requests and the introduction. Commit actions stay in Tier 3. */}
      {editing ? (
        <FormField label="Add from template" helperText="Adds the template’s requests as new ones, skipping any whose wording is already on the list.">
          <TemplatePicker templates={templates} placeholder="Choose a template" onPick={addFromTemplate} />
        </FormField>
      ) : (
        <FormField label="Template" helperText="Sets the requests and the introduction. Recipients and the due date stay as they are.">
          <TemplatePicker templates={templates} value={templateId} onPick={pickTemplate} />
        </FormField>
      )}
      <Heading level={2} step="m" id="ir-send-to">Send to</Heading>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: space.l, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: space.s }}>
          <div style={{ position: 'relative' }} data-popover-trigger="">
            <FormField
              label="Recipients"
              state={tried === 'email' && !recipients.length ? 'error' : undefined}
              helperText={tried === 'email' && !recipients.length
                ? 'Choose at least one recipient, or use Save (no email).'
                : 'Save & Send Email sends each person a link to these requests. Save (no email) needs no recipient.'}
            >
              <Input
                readOnly
                placeholder="Select a responsible or add a new one"
                value=""
                aria-haspopup="listbox"
                aria-expanded={pickerOpen}
                onClick={() => setPickerOpen((o) => !o)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); setPickerOpen(true); } }}
                leadingIcon={<Icon size="s" tone="secondary"><icons.PersonAdd /></Icon>}
                trailingIcon={
                  <ButtonIcon variant="tertiary" size="xs" tabIndex={-1} label={pickerOpen ? 'Hide recipients' : 'Show recipients'} onClick={() => setPickerOpen((o) => !o)}
                    icon={<Icon size="s" tone="secondary">{pickerOpen ? <icons.KeyboardArrowUp /> : <icons.KeyboardArrowDown />}</Icon>} />
                }
              />
            </FormField>
            {pickerOpen && (
              <div ref={panelRef} style={{ position: 'absolute', top: '100%', left: 0, zIndex: zIndex.overlay }}>
                {/* The panel's search takes focus when it opens (combobox pattern). */}
                <ComboboxPanel
                  // eslint-disable-next-line jsx-a11y/no-autofocus
                  autoFocus
                  multiple
                  label="Recipients"
                  searchPlaceholder="Find a person or type an email"
                  items={pickerItems}
                  value={recipients}
                  query={query}
                  onQueryChange={setQuery}
                  onSelect={(v) => {
                    setRecipients((r) => (r.includes(v) ? r.filter((x) => x !== v) : [...r, v]));
                    setQuery('');
                  }}
                  footer={
                    <Button variant="tertiary" size="s" disabled={!EMAIL.test(typed)} leadingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>}
                      onClick={() => { addRecipient(typed); setQuery(''); }}>
                      Add a new responsible
                    </Button>
                  }
                />
              </div>
            )}
          </div>
          {recipients.length > 0 && (
            <div aria-label="Selected recipients" role="group" style={{ display: 'flex', flexWrap: 'wrap', gap: space.xs }}>
              {recipients.map((name) => (
                <Chip key={name} leadingIcon={<Icon size="xs" tone="inherit"><icons.Person /></Icon>} onRemove={() => setRecipients((r) => r.filter((x) => x !== name))}>
                  {name}
                </Chip>
              ))}
            </div>
          )}
        </div>
        <FormField label="Due date" helperText="Recipients see how many days are left. You can change it after saving.">
          <div>
            <Button variant="secondary" leadingIcon={<Icon size="s" tone="inherit"><icons.EditCalendar /></Icon>} onClick={() => setDueOpen(true)}
              aria-label={`Due ${fmt(dueDate)}. Change due date`}>
              Due {fmt(dueDate)}
            </Button>
          </div>
        </FormField>
      </div>
      <FormField label="Introduction" helperText="Shown above the requests. Leave a blank line between paragraphs.">
        <Textarea rows={4} value={intro.replace('{company}', company.name)} onChange={(e) => setIntro(e.target.value)} />
      </FormField>
    </section>
  );

  /* ---- the numbered list ---- */
  const rowStyle = {
    listStyle: 'none', display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) minmax(min-content, 22%) auto',
    alignItems: 'start', gap: space.s, padding: `${space.s} ${space.m}`, borderBottom: `1px solid ${color.stroke.divider}`,
  } as const;
  const number = (n: string, tag?: ReactNode) => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: space.s, paddingTop: space.xs }}>
      <Text as="span" step="m" weight="semiBold" tone="secondary" style={{ fontVariantNumeric: 'tabular-nums' }}>{n}</Text>
      {tag}
    </span>
  );
  const list = (
    <ul aria-label={editing ? 'Requests' : 'Requests to send'} style={{ margin: 0, padding: 0 }}>
      {shownCategories.map((c) => {
        const sent = kept.filter((r) => r.categoryId === c.id);
        const items = drafts.filter((d) => d.categoryId === c.id);
        // New requests are numbered after the last one sent in the category (a removed one keeps its number).
        const base = Math.max(0, ...existing.filter((r) => r.categoryId === c.id).map((r) => r.requestOrder));
        return [
          <li key={`h-${c.id}`} style={{ listStyle: 'none', padding: `${space.s} ${space.m} ${space.xs}`, background: color.bg.subtle, borderBottom: `1px solid ${color.stroke.divider}` }}>
            <Overline>{`${c.order}. ${c.name}`}</Overline>
          </li>,
          ...sent.map((r) => {
            const n = requestNumber(r);
            if (isAnswered(r)) {
              const answer = answerSummary(r);
              const off = isHidden(r);
              return (
                <li key={r.id} style={rowStyle}>
                  {number(n)}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: space.xs, minWidth: 0, paddingTop: space.xs }}>
                    <Text step="m" tone={off ? 'secondary' : undefined}>{r.title}</Text>
                    <span style={{ display: 'flex', alignItems: 'center', gap: space.s, flexWrap: 'wrap' }}>
                      <Chip size="s" leadingIcon={<Icon size="xs" tone="inherit"><icons.Lock /></Icon>}>Answered</Chip>
                      {answer && <Text as="span" step="s" tone="secondary">{answer.node}</Text>}
                      {off && <Chip size="s" leadingIcon={<Icon size="xs" tone="inherit"><icons.VisibilityOff /></Icon>}>Hidden from client</Chip>}
                    </span>
                  </div>
                  <Text step="s" tone="secondary" style={{ paddingTop: space.xs }}>{responseTypeLabel[r.responseType]}</Text>
                  {/* The icon is the state, not the action: a crossed eye means the recipient does not see the request. */}
                  <ButtonIcon variant="tertiary" size="s" aria-pressed={off}
                    label={off ? `Request ${n} is hidden from the client. Show it` : `Request ${n} is shown to the client. Hide it`}
                    onClick={() => setHidden((h) => ({ ...h, [r.id]: !off }))}
                    icon={<Icon size="s" tone="inherit">{off ? <icons.VisibilityOff /> : <icons.Visibility />}</Icon>} />
                </li>
              );
            }
            const title = titles[r.id] ?? r.title;
            const missing = !!tried && !title.trim();
            return (
              <li key={r.id} style={rowStyle}>
                {number(n)}
                <FormField state={missing ? 'error' : undefined} helperText={missing ? 'Write the request or remove it.' : undefined}>
                  <Input aria-label={`Request ${n}`} value={title} onChange={(e) => setTitles((t) => ({ ...t, [r.id]: e.target.value }))} />
                </FormField>
                <Text step="s" tone="secondary" style={{ paddingTop: space.xs }}>{responseTypeLabel[r.responseType]}</Text>
                <ButtonIcon variant="tertiary" size="s" label={`Remove request ${n}`} onClick={() => setGone((g) => new Set(g).add(r.id))}
                  icon={<Icon size="s" tone="inherit"><icons.Delete /></Icon>} />
              </li>
            );
          }),
          ...items.map((d, i) => {
            const n = `${c.order}.${base + i + 1}`;
            const missing = !!tried && !d.title.trim();
            return (
              <li key={d.key} style={rowStyle}>
                {number(n, editing && <Chip size="s">New</Chip>)}
                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <FormField state={missing ? 'error' : undefined} helperText={missing ? 'Write the request or remove it.' : undefined}>
                    <Input
                      aria-label={`Request ${n}`}
                      // Focus a request the analyst just added.
                      ref={(el) => { if (el && focusKey.current === d.key) { el.focus(); focusKey.current = null; } }}
                      placeholder={d.responseType === 'file' ? 'Name the document you need' : 'Write the question'}
                      value={d.title}
                      onChange={(e) => update(d.key, { title: e.target.value })}
                    />
                  </FormField>
                  {d.responseType === 'multiple_choice' && (
                    <OptionsEditor label={`request ${n}`} options={d.options ?? []} short={!!tried && fewOptions(d)} onChange={(options) => update(d.key, { options })} />
                  )}
                </div>
                <TypePicker label={`How request ${n} is answered`} value={d.responseType} onPick={(t) => update(d.key, withType(d, t))} />
                <ButtonIcon variant="tertiary" size="s" label={`Remove request ${n}`} onClick={() => remove(d.key)}
                  icon={<Icon size="s" tone="inherit"><icons.Delete /></Icon>} />
              </li>
            );
          }),
          <li key={`a-${c.id}`} style={{ listStyle: 'none', padding: `${space.xs} ${space.m}`, borderBottom: `1px solid ${color.stroke.divider}` }}>
            <Button variant="tertiary" size="s" leadingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>} onClick={() => add(c.id)}>
              {`Add request to ${c.name}`}
            </Button>
          </li>,
        ];
      })}
      {category === 'all' && (
        <li style={{ listStyle: 'none', padding: space.m }}>
          <Text step="s" tone="secondary">Pick a category on the left to add a request to one that has none yet.</Text>
        </li>
      )}
    </ul>
  );

  return (
    <CompanyLayout
      company={company}
      section="documents"
      date={company.asOf}
      headerEnd={<CompanyActionsButton />}
      subNav={<DocumentsSubNav companyId={company.id} current="requests" />}
      subNavEnd={
        <>
          <Chip size="s" aria-label={`${plural(drafts.length, 'new request')} since the last save`}>{`${drafts.length} new since last save`}</Chip>
          <PortalLinkTools companyId={company.id} notify={notify} />
          <Button variant="tertiary" size="xs" onClick={back}>Cancel</Button>
          {/* The email is the default; the menu saves without telling anyone. */}
          <SplitButton
            variant="primary"
            size="xs"
            leadingIcon={<Icon size="s" tone="inherit"><icons.Send /></Icon>}
            onClick={() => save(true)}
            menuLabel="More save options"
            menuOpen={saveMenu}
            onOpenChange={setSaveMenu}
            menu={
              <ContextMenu label="Save options">
                <MenuItem icon={<Icon size="s" tone="inherit"><icons.Save /></Icon>} onClick={() => save(false)}>Save (no email)</MenuItem>
              </ContextMenu>
            }
          >
            Save &amp; Send Email
          </SplitButton>
        </>
      }
      dock={false}
      overlay={
        <>
          <ToastViewport aria-label="Notifications">
            {toasts.map((t) => <Toast key={t.id} tone={t.tone} onDismiss={() => setToasts((all) => all.filter((x) => x.id !== t.id))}>{t.text}</Toast>)}
          </ToastViewport>
          <DueDateDialog open={dueOpen} onClose={() => setDueOpen(false)} dueDate={dueDate} onSave={setDueDate} />
          <Modal
            open={switchTo !== null}
            onClose={() => setSwitchTo(null)}
            size="s"
            role="alertdialog"
            title={switchTo ? `Replace your ${drafts.length} request${drafts.length === 1 ? '' : 's'} with ‘${switchTo.name}’ (${switchTo.requests.length} request${switchTo.requests.length === 1 ? '' : 's'})?` : ''}
            footer={
              <>
                <Button variant="tertiary" onClick={() => setSwitchTo(null)}>Cancel</Button>
                <Button variant="secondary" disabled={!switchTo?.requests.length} onClick={() => switchTo && addTemplate(switchTo)}>Add to current</Button>
                <Button variant="primary" onClick={() => switchTo && applyTemplate(switchTo)}>Replace</Button>
              </>
            }
          >
            <Text step="m">
              You have edited this request. Replace discards your edits and starts from the template. Add to current keeps
              them and adds the template’s requests, skipping any with the same wording. Recipients and the due date stay as they are.
            </Text>
          </Modal>
        </>
      }
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: space.m }}>
        <Heading level={2} step="2xl">{editing ? 'Edit Requests' : 'New Information Request'}</Heading>
        <Text step="m" tone="secondary">
          {editing
            ? `${company.name} · Report Date ${company.asOf} · ${plural(kept.length, 'request')} sent, ${drafts.length} new`
            : `${company.name} · Report Date ${company.asOf} · ${drafts.length} requests in ${new Set(drafts.map((d) => d.categoryId)).size} categories`}
        </Text>
      </div>

      {tried && problems.length > 0 && (
        <Alert tone="negative" title="These requests can’t be saved yet">
          <ul style={{ margin: 0, paddingLeft: space.l }}>
            {problems.map((p) => <li key={p}><Text step="m">{p}</Text></li>)}
          </ul>
        </Alert>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(min-content, 1fr) minmax(0, 4fr)', gap: space.l, alignItems: 'start' }}>
        {aside}
        <section aria-label="Request" style={{ minWidth: 0, border: `1px solid ${color.stroke.default}`, borderRadius: radius.s, background: color.bg.surface }}>
          {sendTo}
          {list}
        </section>
      </div>
    </CompanyLayout>
  );
}
