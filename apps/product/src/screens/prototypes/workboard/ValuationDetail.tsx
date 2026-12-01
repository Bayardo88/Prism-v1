/**
 * The Workboard Valuation dialog for one row, a copy of the workboard-v2 frame
 * "Valuation dialog" (Figma mZ0cFiczRr3UCglYIO6Ot0, 16:1888): the top card (title,
 * next-step button, status, folder and onboarding, people, figures, deal), then
 * Valued Entity, Model and Notes. Composed from the Workboard family with its
 * `compact` variants. Prototype data only.
 */
import { useEffect, useRef, useState } from 'react';
import {
  AssigneeCard, Button, Chip, type ChipStyle, DealCard, FigureList, Icon, Link, NoteCard, NoteComposer, SegmentedControl,
  StatusTrigger, StepAssignMenu, ValuationModal, ValuationPanel, ValuationSummary, icons, space,
  type RichTextFormat, type StepAssignStep,
} from '@scalar/design-system';
import { TEAM, usDate, type WorkItem } from './data.js';
import { doneFromRow, firstOpen, nextAfter, rowStepOf, statusOf, toggled, type ValuationStatus } from './actionsFlow.js';
import { usd } from '../../../data/fixtures.js';
import { ActionsPanel } from './ActionsPanel.js';

const noop = () => undefined;
const notesButton = (label: string) => <Button variant="secondary" size="xs" aria-label={label}>Notes</Button>;
const MODEL_STEPS = ['Draft', 'Review', 'In-Process USA', 'Final', 'Review Final', 'Complete'];
const toStep = (item: WorkItem): StepAssignStep[] =>
  MODEL_STEPS.map((s, i) => ({ id: String(i), label: s, done: s === item.modelStatus ? false : i < MODEL_STEPS.indexOf(item.modelStatus) }));

function NotesPanel({ company }: { company: string }) {
  const [tab, setTab] = useState('valuation');
  const [formats, setFormats] = useState<RichTextFormat[]>([]);
  const toggle = (f: RichTextFormat) => setFormats((on) => (on.includes(f) ? on.filter((x) => x !== f) : [...on, f]));
  return (
    <ValuationPanel aria-label="Notes">
      <SegmentedControl
        fullWidth
        checkSelected={false}
        label="Notes"
        value={tab}
        onChange={setTab}
        options={[{ value: 'valuation', label: 'Valuation Notes (2)' }, { value: 'model', label: 'Model Support Notes (1)' }]}
      />
      <NoteCard compact author="James Hemingway" timestamp="Sep 18, 2025 12:11 PM" dateTime="2025-09-18T12:11" onDelete={noop}>Note test</NoteCard>
      <NoteCard compact author="Olivia Barrand" timestamp="Sep 18, 2025 12:11 PM" dateTime="2025-09-18T12:11" onDelete={noop}>Note test</NoteCard>
      <NoteComposer activeFormats={formats} onToggleFormat={toggle} onSave={noop} placeholder="Add a note for the reviewer" aria-label={`Add a note about ${company}`} />
    </ValuationPanel>
  );
}

/** The Action Pill's timings: the tick plays for SETTLE_MS, the next action fades in over ARRIVE_MS. */
const SETTLE_MS = 520;
const ARRIVE_MS = 260;
const STATUS_CHIP: Record<ValuationStatus, ChipStyle> = { Pending: 'warning', 'In progress': 'positive', Complete: 'positive' };

export function ValuationDetail({ item, onClose, actionsOpen = false, noModel = false, unstarted = false, onProgress, onStartOnboarding }: {
  item: WorkItem;
  onClose: () => void;
  actionsOpen?: boolean;
  noModel?: boolean;
  /** Open as a valuation that has not been started: nothing done, Pending. */
  unstarted?: boolean;
  /** The next action changed; the grid row's step, when the grid has a matching one. */
  onProgress?: (rowStep: number) => void;
  /** Start Onboarding Email: the Workboard opens the company-requests page in a new tab. */
  onStartOnboarding?: (company: string) => void;
}) {
  const [steps, setSteps] = useState<StepAssignStep[]>(() => toStep(item));
  const [team, setTeam] = useState('arg');
  const [open, setOpen] = useState(false);
  const [actions, setActions] = useState(actionsOpen);
  const [hasModel, setHasModel] = useState(!noModel && (item.modelStatus !== 'Draft' || item.team === 'ARG'));
  // The Actions checklist. The header names the next action, the chip the overall status.
  const [done, setDone] = useState<string[]>(() => (unstarted ? [] : doneFromRow(item.step)));
  const [shown, setShown] = useState<string | null>(() => firstOpen(unstarted ? [] : doneFromRow(item.step)));
  /** The action whose tick is playing in the header right now. */
  const [settling, setSettling] = useState<string | null>(null);
  const [arriving, setArriving] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => { const t = timers.current; return () => t.forEach((x) => window.clearTimeout(x)); }, []);

  const advance = (next: string[], to: string | null) => {
    setDone(next);
    setShown(to);
    const row = rowStepOf(to);
    if (row !== undefined) onProgress?.(row);
  };
  const select = (label: string) => {
    if (settling) return;
    const next = toggled(done, label);
    // Un-ticking reopens the first open action, no animation.
    if (done.includes(label)) { advance(next, firstOpen(next)); return; }
    const to = (after: string[]) => (after.length === 0 ? firstOpen(after) : nextAfter(label, after));
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { advance(next, to(next)); return; }
    // The chosen action becomes the current one, plays the tick, then the next in line arrives.
    setShown(label);
    setSettling(label);
    timers.current.push(window.setTimeout(() => {
      setSettling(null);
      advance(next, to(next));
      setArriving(true);
      timers.current.push(window.setTimeout(() => setArriving(false), ARRIVE_MS));
    }, SETTLE_MS));
  };
  const status = statusOf(done);

  // Starting onboarding opens the company-requests page in its own Workboard tab, next to Default, and closes this dialog.
  const startOnboarding = () => { onStartOnboarding?.(item.company); onClose(); };
  const people = TEAM.map((p) => ({ id: p, name: p }));
  const modelTeam = (
    <SegmentedControl
      label="Model team"
      value={team}
      onChange={setTeam}
      options={[{ value: 'arg', label: 'ARG' }, { value: 'slc', label: 'SLC' }, { value: 'waiting', label: 'Is Waiting' }]}
    />
  );

  return (
    <>
    <ValuationModal
      open
      onClose={onClose}
      aria-label={`Valuation: ${item.company}`}
      summary={(
        <ValuationSummary
          tags={(
            <>
              <Chip styleVariant="positive">{item.rush ? 'Rush' : 'New Business'}</Chip>
              <span className="scalar-valuation-summary__notice">NOTICE: This Valuation has a special Notice message on it in Attio</span>
            </>
          )}
          status={(
            <>
              <span style={{ position: 'relative' }}>
                <Button
                  variant="primary"
                  size="m"
                  className={settling ? 'scalar-button--settling' : undefined}
                  leadingIcon={<Icon size="m" tone="inherit" className="scalar-action-pill__mark">{settling || shown === null ? <icons.Check /> : <icons.RadioButtonUnchecked />}</Icon>}
                  trailingIcon={<Icon size="l" tone="inherit"><icons.KeyboardArrowDown /></Icon>}
                  aria-expanded={actions}
                  aria-haspopup="true"
                  onClick={() => setActions((a) => !a)}
                >
                  <span key={shown ?? 'done'} className={['scalar-action__label', arriving && 'scalar-action__label--arriving'].filter(Boolean).join(' ')}>
                    {shown ?? 'All steps complete'}
                  </span>
                </Button>
                {actions && (
                  <div style={{ position: 'absolute', right: 0, top: '100%', marginTop: space.xs, zIndex: 1 }}>
                    <ActionsPanel done={settling ? [...done, settling] : done} onSelect={select} onOnboardingEmail={startOnboarding} />
                  </div>
                )}
              </span>
              <span className="scalar-valuation-summary__status-label">Status:</span>
              <Chip styleVariant={STATUS_CHIP[status]}>{status}</Chip>
              <Button variant="tertiary" size="m" onClick={onClose}>Close</Button>
            </>
          )}
          subject={<Link href="#company">{item.company} ({item.tags[0]})</Link>}
          meta={(
            <>
              <span className="scalar-valuation-summary__meta-label">Folder:</span>
              <Link href="#folder" size="s">IRC 409A 2025.12</Link>
              <Chip styleVariant="info">5 Documents</Chip>
              <Button variant="secondary" size="xs" onClick={startOnboarding}>
                Start Onboarding Email:
                <Chip styleVariant="default">0 / 0 Documents</Chip>
                <Chip styleVariant="default">0 / 0 Questions</Chip>
              </Button>
              <Button variant="secondary" size="xs">Process Report</Button>
            </>
          )}
          people={(
            <>
              <AssigneeCard compact emphasis="lead" roleLabel="Engagement Manager" name={item.manager} onEdit={noop} />
              <AssigneeCard compact emphasis="outline" roleLabel="Valuation Lead" name={item.consultant} onEdit={noop} />
              <AssigneeCard compact roleLabel="Other Consultant" name={item.preparer} onEdit={noop} />
              <AssigneeCard compact roleLabel="Other Consultant" name={item.reviewer} onEdit={noop} />
            </>
          )}
          figures={(
            <FigureList
              items={[
                { label: 'Valuation Date:', value: usDate(item.valuationDate) },
                { label: 'Valuation Fee:', value: usd.format(item.fee) },
                { label: 'Net Value:', value: usd.format(item.fee) },
                { label: 'Split:', value: usd.format(item.fee) },
                { label: 'Booking Date:', value: '12/17/2025' },
              ]}
            />
          )}
          aside={(
            <DealCard
              compact
              title="Deal"
              stage="In service"
              company={`${item.company} (${item.tags[0]})`}
              companyHref="#deal"
              notice="NOTICE: Per Matt, no need to send an EL for this"
              contract="Signed_EL"
              contractHref="#contract"
              contractAction={<Button variant="secondary" size="xs">Send Final Invoice</Button>}
              totals={[{ label: 'NET', value: usd.format(item.fee) }, { label: 'DUE', value: usd.format(item.fee) }]}
              owner={{ name: item.manager, role: 'EM' }}
              onEditOwner={noop}
            />
          )}
        />
      )}
    >
      <ValuationPanel
        title="Valued Entity"
        action={notesButton('Valued entity notes')}
        footer={(
          <>
            <AssigneeCard compact emphasis="inverse" roleLabel="Primary Contact" name="Bob Dylan" action={notesButton('Primary contact notes')} />
            <AssigneeCard compact emphasis="muted" roleLabel="Sales Rep" name="Leonel Messi" onEdit={noop} />
          </>
        )}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: space.m }}>
          <Link href="#company" size="m" style={{ fontWeight: 'var(--font-weight-semi-bold)' }}>{item.company} ({item.tags[0]})</Link>
          <div style={{ display: 'flex', flexDirection: 'column', gap: space.xs }}>
            <span className="scalar-valuation-summary__meta-label" style={{ fontWeight: 'var(--font-weight-regular)', fontSize: 'var(--font-size-text-s)' }}>Categories:</span>
            <span style={{ display: 'flex', flexWrap: 'wrap', gap: space.xs }}>
              <Chip styleVariant="info">Technology</Chip>
              <Chip styleVariant="info">Venture Capital</Chip>
              <Chip styleVariant="info">Business Supplies</Chip>
            </span>
          </div>
          <span style={{ display: 'flex', gap: space.s }}>
            <Link href="#web" size="s">7learnings.com</Link>
            <Link href="#linkedin" size="s">LinkedIn</Link>
            <Link href="#x" size="s">X</Link>
          </span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: space.xs }}>
            <span className="scalar-valuation-summary__meta-label" style={{ fontWeight: 'var(--font-weight-regular)', fontSize: 'var(--font-size-text-s)' }}>Folder:</span>
            <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
              <Link href="#folder" size="m" style={{ fontWeight: 'var(--font-weight-semi-bold)' }}>Folder_name</Link>
              <Chip styleVariant="warning">Folder Not Checked</Chip>
            </span>
          </div>
        </div>
      </ValuationPanel>

      {hasModel ? (
        <ValuationPanel
          title="Model"
          action={modelTeam}
          footer={(
            <>
              <AssigneeCard compact emphasis="muted" roleLabel="Preparer" name={item.preparer} onEdit={noop} />
              <AssigneeCard compact emphasis="muted" roleLabel="Reviewer" name={item.reviewer} onEdit={noop} />
            </>
          )}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: space.m }}>
            <span aria-hidden style={{ whiteSpace: 'nowrap' }}>Model Status:</span>
            <StatusTrigger size="l" fullWidth label="Model status" value={item.modelStatus} expanded={open} onClick={() => setOpen((o) => !o)} />
          </div>
          {open && (
            <StepAssignMenu
              surface="inline"
              label="Model status"
              steps={steps}
              people={people}
              onAssign={(id, ids) => setSteps(steps.map((s) => (s.id === id ? { ...s, assignees: people.filter((p) => ids.includes(p.id)) } : s)))}
            />
          )}
        </ValuationPanel>
      ) : (
        <ValuationPanel title="Model" action={modelTeam}>
          <div className="scalar-valuation-panel__empty">
            <p className="scalar-valuation-panel__empty-title">A model support needs to be created before this area becomes available</p>
            <p className="scalar-valuation-panel__empty-body">Model Support Required</p>
            <Button variant="primary" size="m" onClick={() => setHasModel(true)}>Create Model Support</Button>
          </div>
        </ValuationPanel>
      )}
      <NotesPanel company={item.company} />
    </ValuationModal>
    </>
  );
}
