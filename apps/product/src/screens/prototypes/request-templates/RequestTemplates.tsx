/**
 * Request Templates — where a firm keeps the request lists its analysts start
 * an Information Request from (stakeholder feedback, Nov 2026). Opened from the
 * user menu, beside Comp groups.
 *
 * Left: the firm's templates. Right: the open template, edited like the request
 * builder — name, introduction, then the numbered requests by category, each
 * with its wording and how it is answered. Nothing is kept until Save; the
 * request builder reads what was saved.
 *
 * A firm admin edits their own firm's templates. A Scalar super user also gets
 * the Firm filter in Tier 3 and can edit any firm's (Prototype panel › "Scalar
 * super user"; state `super-user` opens the page that way, `default` as a
 * firm admin).
 *
 * Prototype (proto:request-templates): no Figma frames yet.
 */
import { useEffect, useRef, useState } from 'react';
import {
  Alert, Button, ButtonIcon, Chip, EmptyState, FormField, Heading, Icon, Input, Modal, Overline, TertiaryMenu, Text,
  Textarea, Toast, ToastViewport, color, icons, radius, size, space,
} from '@scalar/design-system';
import type { ScreenProps } from '../../../types.js';
import { firm, firms } from '../../../data/fixtures.js';
import { AppFrame, scrollBody } from '../../../shell/AppFrame.js';
import { PageHeader } from '../../../shell/PageHeader.js';
import { PrototypePanel } from '../../../shell/PrototypePanel.js';
import { useSuperUser } from '../../../shell/viewAs.js';
import { CompanyRow, FilterSelect, columnPanel } from '../../p05-documents/parts.js';
import type { RequestTemplate, TemplateRequest } from '../../p10-company-documents/data.js';
import { OptionsEditor, TypePicker } from '../../p10-company-documents/InformationRequest.js';
import { CATEGORIES as STANDARD_CATEGORIES, MIN_OPTIONS, fewOptions, withType, writtenOptions } from '../../p10-company-documents/requestData.js';
import { formatDay } from '../request-portal/model.js';
import { resetTemplates, useTemplates } from './templatesStore.js';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const today = () => new Date().toISOString().slice(0, 10);
const same = (a: RequestTemplate[], b: RequestTemplate[]) => JSON.stringify(a) === JSON.stringify(b);

interface Note { id: number; tone: 'positive' | 'negative' | 'info'; text: string }

/** One firm's templates. Remounted (by key) when the firm changes, so a draft never crosses firms. */
function FirmTemplates({ firmId, superUser, onFirmChange }: { firmId: string; superUser: boolean; onFirmChange: (id: string) => void }) {
  const firmName = firms.find((f) => f.id === firmId)?.name ?? firm.name;
  const [saved, setSaved] = useTemplates(firmId);
  const [draft, setDraft] = useState<RequestTemplate[]>(saved);
  const [openId, setOpenId] = useState<string | undefined>(saved[0]?.id);
  const [tried, setTried] = useState(false);
  const [deleting, setDeleting] = useState<RequestTemplate | null>(null);
  /** The firm the super user asked for while this one has unsaved changes. */
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const focusAt = useRef<string | null>(null);
  const notify = (tone: Note['tone'], text: string) => {
    const id = Date.now() + Math.random();
    setNotes((n) => [...n, { id, tone, text }]);
    window.setTimeout(() => setNotes((n) => n.filter((x) => x.id !== id)), 4500);
  };

  const open = draft.find((t) => t.id === openId);
  const dirty = !same(draft, saved);
  const changed = (t: RequestTemplate) => { const was = saved.find((s) => s.id === t.id); return !was || !same([was], [t]); };
  const patch = (p: Partial<RequestTemplate>) => setDraft((all) => all.map((t) => (t.id === openId ? { ...t, ...p } : t)));
  const setRequests = (fn: (rs: TemplateRequest[]) => TemplateRequest[]) => { if (open) patch({ requests: fn(open.requests) }); };

  // The standard categories, then the ones added to the open template.
  const CATEGORIES = [...STANDARD_CATEGORIES, ...(open?.categories ?? [])];
  const [naming, setNaming] = useState<{ value: string; error?: string } | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const namingOpen = naming !== null;
  useEffect(() => { if (namingOpen) nameRef.current?.focus(); }, [namingOpen]);
  useEffect(() => setNaming(null), [openId]);
  const addCategory = () => {
    if (!naming || !open) return;
    const name = naming.value.trim();
    if (!name) { setNaming(null); return; }
    if (CATEGORIES.some((c) => c.name.trim().toLowerCase() === name.toLowerCase())) {
      setNaming({ ...naming, error: `There is already a category called ${name}.` });
      return;
    }
    const id = `c-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    patch({ categories: [...(open.categories ?? []), { id, order: Math.max(0, ...CATEGORIES.map((c) => c.order)) + 1, name }] });
    setNaming(null);
  };

  const unnamed = draft.filter((t) => !t.name.trim()).length;
  const blank = draft.reduce((n, t) => n + t.requests.filter((r) => !r.title.trim()).length, 0);
  const short = draft.reduce((n, t) => n + t.requests.filter(fewOptions).length, 0);
  const problems = tried ? [
    unnamed > 0 && `${plural(unnamed, 'template')} ${unnamed === 1 ? 'has' : 'have'} no name.`,
    blank > 0 && `${plural(blank, 'request')} ${blank === 1 ? 'has' : 'have'} no wording. Write ${blank === 1 ? 'it' : 'them'} or remove ${blank === 1 ? 'it' : 'them'}.`,
    short > 0 && `${plural(short, 'Multiple Options request')} ${short === 1 ? 'needs' : 'need'} at least ${MIN_OPTIONS} options.`,
  ].filter((p): p is string => !!p) : [];

  const add = () => {
    const t: RequestTemplate = { id: `t-${Date.now()}`, name: 'New template', updatedAt: today(), introduction: ['Hello {company} team,', 'Thank you,\n{sender}'], requests: [] };
    setDraft((all) => [...all, t]);
    setOpenId(t.id);
  };
  const save = () => {
    setTried(true);
    if (unnamed || blank || short) return;
    // Only the templates that changed take today's date.
    // A category added here with no request under it is not kept.
    const next = draft.map((t) => {
      const used = t.categories?.filter((c) => t.requests.some((r) => r.categoryId === c.id));
      const { categories: _dropped, ...rest } = t;
      // Options belong to Multiple Options only, and blank ones are not kept.
      rest.requests = rest.requests.map(({ options: _o, ...r }) => (r.responseType === 'multiple_choice' ? { ...r, options: writtenOptions({ options: _o }) } : r));
      const tidy: RequestTemplate = used?.length ? { ...rest, categories: used } : rest;
      return changed(t) ? { ...tidy, updatedAt: today() } : tidy;
    });
    setSaved(next); setDraft(next); setTried(false);
    notify('positive', `${firmName}’s request templates saved. New requests start from them.`);
  };
  const remove = (t: RequestTemplate) => {
    const rest = draft.filter((x) => x.id !== t.id);
    setDraft(rest); setOpenId(rest[0]?.id); setDeleting(null);
  };
  const pickFirm = (id: string) => { if (id === firmId) return; if (dirty) setLeaveTo(id); else onFirmChange(id); };

  /* ---- the open template ---- */
  const rowStyle = {
    listStyle: 'none', display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) minmax(min-content, 22%) auto',
    alignItems: 'start', gap: space.s, padding: `${space.s} ${space.m}`, borderBottom: `1px solid ${color.stroke.divider}`,
  } as const;
  const editor = open && (
    <>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: space.m }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <FormField label="Template name" state={tried && !open.name.trim() ? 'error' : undefined} helperText={tried && !open.name.trim() ? 'Name the template.' : undefined}>
            <Input value={open.name} onChange={(e) => patch({ name: e.target.value })} />
          </FormField>
        </div>
        <Button variant="tertiary" tone="negative" size="s" leadingIcon={<Icon size="s" tone="inherit"><icons.Delete /></Icon>} onClick={() => setDeleting(open)}>
          Delete template
        </Button>
      </div>
      <FormField label="Introduction" helperText="Opens the recipient’s page and the request email. {company} and {sender} are filled in when a request is sent.">
        <Textarea rows={5} value={open.introduction.join('\n\n')} onChange={(e) => patch({ introduction: e.target.value.split(/\n\s*\n/) })} />
      </FormField>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: space.s }}>
        <Heading level={3} step="m">Requests</Heading>
        <Text step="s" tone="secondary">{`${plural(open.requests.length, 'request')} in ${new Set(open.requests.map((r) => r.categoryId)).size} of ${CATEGORIES.length} categories`}</Text>
      </div>
      <ul aria-label={`Requests in ${open.name || 'this template'}`} style={{ margin: 0, padding: 0, background: color.bg.surface, border: `1px solid ${color.stroke.divider}`, borderRadius: radius.s }}>
        {CATEGORIES.map((c) => {
          const items = open.requests.map((r, i) => ({ r, i })).filter(({ r }) => r.categoryId === c.id);
          return [
            <li key={`h-${c.id}`} style={{ listStyle: 'none', padding: `${space.s} ${space.m} ${space.xs}`, background: color.bg.subtle, borderBottom: `1px solid ${color.stroke.divider}` }}>
              <Overline>{`${c.order}. ${c.name}`}</Overline>
            </li>,
            ...items.map(({ r, i }, at) => {
              const n = `${c.order}.${at + 1}`;
              const missing = tried && !r.title.trim();
              const focusKey = `${open.id}:${i}`;
              return (
                <li key={`${c.id}-${i}`} style={rowStyle}>
                  <Text as="span" step="m" weight="semiBold" tone="secondary" style={{ paddingTop: space.xs, fontVariantNumeric: 'tabular-nums' }}>{n}</Text>
                  <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                    <FormField state={missing ? 'error' : undefined} helperText={missing ? 'Write the request or remove it.' : undefined}>
                      <Input
                        aria-label={`Request ${n}`}
                        // Focus a request that was just added.
                        ref={(el) => { if (el && focusAt.current === focusKey) { el.focus(); focusAt.current = null; } }}
                        placeholder={r.responseType === 'file' ? 'Name the document you need' : 'Write the question'}
                        value={r.title}
                        onChange={(e) => setRequests((rs) => rs.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
                      />
                    </FormField>
                    {r.responseType === 'multiple_choice' && (
                      <OptionsEditor label={`request ${n}`} options={r.options ?? []} short={tried && fewOptions(r)}
                        onChange={(options) => setRequests((rs) => rs.map((x, j) => (j === i ? { ...x, options } : x)))} />
                    )}
                  </div>
                  <TypePicker label={`How request ${n} is answered`} value={r.responseType}
                    onPick={(t) => setRequests((rs) => rs.map((x, j) => (j === i ? withType(x, t) : x)))} />
                  <ButtonIcon variant="tertiary" size="s" label={`Remove request ${n}`} onClick={() => setRequests((rs) => rs.filter((_, j) => j !== i))}
                    icon={<Icon size="s" tone="inherit"><icons.Delete /></Icon>} />
                </li>
              );
            }),
            <li key={`a-${c.id}`} style={{ listStyle: 'none', padding: `${space.xs} ${space.m}`, borderBottom: `1px solid ${color.stroke.divider}` }}>
              <Button variant="tertiary" size="s" leadingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>}
                onClick={() => { focusAt.current = `${open.id}:${open.requests.length}`; setRequests((rs) => [...rs, { title: '', categoryId: c.id, responseType: 'file' }]); }}>
                {`Add request to ${c.name}`}
              </Button>
            </li>,
          ];
        })}
        {/* New categories are added here, at the foot of the list. One with no request is dropped on save. */}
        <li style={{ listStyle: 'none', padding: `${space.s} ${space.m}` }}>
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
            <Button variant="secondary" size="s" leadingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>} onClick={() => setNaming({ value: '' })}>
              Add category
            </Button>
          )}
        </li>
      </ul>
    </>
  );

  return (
    <AppFrame
      area="settings"
      overlay={
        <>
          <ToastViewport aria-label="Notifications">
            {notes.map((n) => <Toast key={n.id} tone={n.tone} onDismiss={() => setNotes((all) => all.filter((x) => x.id !== n.id))}>{n.text}</Toast>)}
          </ToastViewport>
          <Modal open={!!deleting} onClose={() => setDeleting(null)} title="Delete this template?" size="s"
            footer={<>
              <Button variant="secondary" onClick={() => setDeleting(null)}>Keep template</Button>
              <Button tone="negative" onClick={() => deleting && remove(deleting)}>Delete template</Button>
            </>}>
            <Text step="m">{`‘${deleting?.name}’ and its ${plural(deleting?.requests.length ?? 0, 'request')} leave ${firmName}’s templates when you save. Requests already sent from it stay as they are.`}</Text>
          </Modal>
          <Modal open={!!leaveTo} onClose={() => setLeaveTo(null)} title="Leave without saving?" size="s"
            footer={<>
              <Button variant="secondary" onClick={() => setLeaveTo(null)}>Keep editing</Button>
              <Button tone="negative" onClick={() => leaveTo && onFirmChange(leaveTo)}>Discard changes</Button>
            </>}>
            <Text step="m">{`Your changes to ${firmName}’s templates have not been saved.`}</Text>
          </Modal>
          <PrototypePanel superUser>
            <Button size="s" variant="secondary" onClick={() => { resetTemplates(firmId); onFirmChange(firmId); }}>Reset templates</Button>
          </PrototypePanel>
        </>
      }
    >
      <PageHeader title="Request Templates" />
      <TertiaryMenu
        label="Firm and template tools"
        end={<>
          {dirty && <Chip size="s">Unsaved changes</Chip>}
          <Button variant="secondary" size="xs" leadingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>} onClick={add}>New template</Button>
          <Button variant="primary" size="xs" disabled={!dirty} onClick={save}>Save</Button>
        </>}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: space.m }}>
          {superUser ? (
            <>
              <FilterSelect label="Firm" value={firmId} onChange={pickFirm} options={firms.map((f) => ({ value: f.id, label: f.name }))} />
              <Chip size="s" leadingIcon={<Icon size="xs" tone="inherit"><icons.Shield /></Icon>}>Scalar super user</Chip>
            </>
          ) : (
            <Text as="span" step="s" tone="secondary" style={{ whiteSpace: 'nowrap' }}>{firmName}</Text>
          )}
        </span>
      </TertiaryMenu>
      <main style={{ ...scrollBody, display: 'flex', gap: space.l, padding: space.l, alignItems: 'stretch' }}>
        <section aria-label="Templates" style={{ ...columnPanel, flex: `0 0 calc(${size.control.l} * 7.5)`, minWidth: 0, display: 'flex', flexDirection: 'column', gap: space.s, overflowY: 'auto' }}>
          <Text step="s" tone="secondary" role="status">{`${plural(draft.length, 'template')} · ${firmName}`}</Text>
          {draft.map((t) => (
            <CompanyRow key={t.id} name={t.name || 'Untitled template'} selected={t.id === openId} onClick={() => setOpenId(t.id)}
              end={<Text as="span" step="s" tone="secondary" style={{ whiteSpace: 'nowrap' }}>{changed(t) ? 'Edited' : plural(t.requests.length, 'request')}</Text>} />
          ))}
        </section>
        <section aria-label={open ? `${open.name} template` : 'Template'} style={{ ...columnPanel, flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: space.l, overflowY: 'auto' }}>
          {problems.length > 0 && (
            <Alert tone="negative" title="These templates can’t be saved yet">
              {problems.join(' ')}
            </Alert>
          )}
          {open ? (
            <>
              {open.updatedAt && !changed(open) && <Text step="s" tone="secondary">{`Last edited ${formatDay(open.updatedAt)}`}</Text>}
              {editor}
            </>
          ) : (
            <EmptyState type="no-data" title="No templates yet" body={`Add one with New template. ${firmName}’s analysts will start their requests from it.`} />
          )}
        </section>
      </main>
    </AppFrame>
  );
}

export function RequestTemplates({ state }: ScreenProps) {
  const [superUser, setSuperUser] = useSuperUser();
  // Each catalog link opens the page in its role; the Prototype panel's switch changes it from there.
  useEffect(() => {
    if (state === 'super-user') setSuperUser(true);
    else if (state === 'default') setSuperUser(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  const [firmId, setFirmId] = useState(firm.id);
  // A firm admin only ever sees their own firm.
  const shownFirm = superUser ? firmId : firm.id;
  const [version, setVersion] = useState(0);
  return (
    <FirmTemplates
      key={`${shownFirm}:${version}`}
      firmId={shownFirm}
      superUser={superUser}
      onFirmChange={(id) => { setFirmId(id); setVersion((v) => v + 1); }}
    />
  );
}
