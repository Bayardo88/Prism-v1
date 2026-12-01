/** Assignments (38:8722 empty · 38:9272 project list · 38:9852 filled): assign preparers and reviewers to several models at once. */
import { useState } from 'react';
import {
  Button, Checkbox, Chip, FloatingLabelSelect, Heading, ModalSearch, SelectMenu, SelectMenuOption, Text, ButtonIcon, Icon, icons,
  color, radius, space, zIndex,
} from '@scalar/design-system';
import { MODEL_STATUSES, TEAM, WORK_ITEMS, type ModelStatus } from './data.js';

interface Line { project: string; status: ModelStatus; preparers: string[]; reviewers: string[] }
const blank = (): Line => ({ project: '', status: 'Draft', preparers: [], reviewers: [] });

/** A chip field: the people chosen, and a + that opens the rest of the team. */
function PeopleField({ label, value, onChange }: { label: string; value: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const rest = TEAM.filter((t) => !value.includes(t));
  return (
    <div style={{ position: 'relative' }}>
      <Text step="s" tone="secondary" id={`${label}-l`}>{label}</Text>
      <div
        role="group"
        aria-labelledby={`${label}-l`}
        style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: space.xs, minHeight: 'var(--size-control-m)', padding: space.xs, border: `1px solid ${color.stroke.control}`, borderRadius: radius.m }}
      >
        {value.map((p) => <Chip key={p} size="s" styleVariant="info" onRemove={() => onChange(value.filter((v) => v !== p))} removeLabel={`Remove ${p}`}>{p}</Chip>)}
        <ButtonIcon variant="tertiary" size="xs" label={`Add ${label.toLowerCase()}`} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)} icon={<Icon size="s" tone="inherit"><icons.Add /></Icon>} />
      </div>
      {open && (
        <div style={{ position: 'absolute', top: '100%', left: 0, zIndex: zIndex.overlay, marginTop: space.xs }}>
          <SelectMenu label={label} onEscape={() => setOpen(false)}>
            {rest.map((p) => <SelectMenuOption key={p} onSelect={() => { onChange([...value, p]); setOpen(false); }}>{p}</SelectMenuOption>)}
          </SelectMenu>
        </div>
      )}
    </div>
  );
}

export function Assignments({ state }: { state: string }) {
  const [lines, setLines] = useState<Line[]>(state === 'filled'
    ? [
      { project: WORK_ITEMS[0]!.company, status: 'In-Process ARG', preparers: [TEAM[2]!, TEAM[4]!], reviewers: [TEAM[7]!] },
      { project: WORK_ITEMS[1]!.company, status: 'Review', preparers: [TEAM[3]!], reviewers: [TEAM[8]!, TEAM[9]!] },
      { project: WORK_ITEMS[2]!.company, status: 'Draft', preparers: [TEAM[5]!, TEAM[6]!, TEAM[10]!], reviewers: [TEAM[11]!] },
    ]
    : [blank()]);
  const [picking, setPicking] = useState(state === 'project-list');
  const [chosen, setChosen] = useState<string[]>(state === 'project-list' ? [WORK_ITEMS[1]!.company, WORK_ITEMS[3]!.company] : []);
  const [query, setQuery] = useState('');
  const [saved, setSaved] = useState(false);
  const patch = (i: number, p: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const empty = lines.every((l) => !l.project);
  const projects = WORK_ITEMS.filter((w) => w.company.toLowerCase().includes(query.toLowerCase()));

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: space.m }}>
        <Heading level={2} step="l">Models</Heading>
        <div style={{ display: 'flex', gap: space.s }}>
          <Button variant="secondary" onClick={() => setLines((ls) => [...ls, blank()])}>Assign Another User</Button>
          <Button variant="primary" disabled={empty} onClick={() => setSaved(true)}>Save Assignments</Button>
        </div>
      </div>
      {saved && <Text step="s" tone="secondary" role="status">Assignments saved for {lines.filter((l) => l.project).length} model(s).</Text>}
      {lines.map((l, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: space.m, alignItems: 'start', position: 'relative' }}>
          <FloatingLabelSelect
            label="Project"
            value={l.project}
            onFocus={() => undefined}
            onChange={(e) => patch(i, { project: e.target.value })}
          >
            <option value="">{''}</option>
            {WORK_ITEMS.map((w) => <option key={w.id} value={w.company}>{w.company}</option>)}
          </FloatingLabelSelect>
          <FloatingLabelSelect label="Model Status" value={l.status} onChange={(e) => patch(i, { status: e.target.value as ModelStatus })}>
            {MODEL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </FloatingLabelSelect>
          <PeopleField label="Preparers" value={l.preparers} onChange={(v) => patch(i, { preparers: v })} />
          <PeopleField label="Reviewers" value={l.reviewers} onChange={(v) => patch(i, { reviewers: v })} />
        </div>
      ))}
      {empty && <Text step="m" tone="secondary">Choose a project, then pick who prepares and reviews its models. Add more rows to assign several projects at once.</Text>}
      <div>
        <Button variant="tertiary" aria-expanded={picking} aria-haspopup="listbox" onClick={() => setPicking((p) => !p)}>Pick several projects</Button>
        {picking && (
          <div style={{ marginTop: space.xs, width: 'calc(var(--size-control-m) * 8)', background: color.bg.surfaceRaised, border: `1px solid ${color.stroke.subtle}`, borderRadius: radius.m, padding: space.s, display: 'flex', flexDirection: 'column', gap: space.xs }}>
            <ModalSearch placeholder="Search" aria-label="Search projects" value={query} onChange={(e) => setQuery(e.target.value)} />
            {projects.map((w) => (
              <Checkbox key={w.id} size="s" checked={chosen.includes(w.company)} onChange={() => setChosen((c) => (c.includes(w.company) ? c.filter((x) => x !== w.company) : [...c, w.company]))}>{w.company}</Checkbox>
            ))}
            <Button variant="primary" size="s" disabled={!chosen.length} onClick={() => { setLines(chosen.map((p) => ({ ...blank(), project: p }))); setPicking(false); }}>Assign {chosen.length || ''}</Button>
          </div>
        )}
      </div>
    </>
  );
}
