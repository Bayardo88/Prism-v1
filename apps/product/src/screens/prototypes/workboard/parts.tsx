/** Cells and chips shared by the Workboard grids (workboard-v2: Action / Due Date / person cells). */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ActionPill, Avatar, Chip, Cell, DueDatePill, StepMenu, StepMenuAction, StepMenuSection, StepMenuToggle, Text,
  dueUrgency, shiftIsoDate, radius, space, type ChipStyle, type StepMenuStep, type WorkflowTone,
} from '@scalar/design-system';
import { STEPS, TODAY, initialsOf, type ModelStatus, type WorkItem } from './data.js';

export const toneOf = (label: string, tones: Record<string, WorkflowTone>, fallback: WorkflowTone = 'brand') => tones[label] ?? fallback;

/** An avatar and a name, as in the Figma person cells. */
export function Person({ name }: { name: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: space.xs, minWidth: 0 }}>
      <Avatar size="xs" initials={initialsOf(name)} />
      <Text step="s" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</Text>
    </span>
  );
}

const MODEL_CHIP: Record<ModelStatus, ChipStyle> = {
  Draft: 'default', Review: 'warning', 'In-Process USA': 'negative', 'In-Process ARG': 'info', Final: 'ai', Complete: 'positive',
};
export const ModelChip = ({ status }: { status: ModelStatus }) => <Chip size="s" styleVariant={MODEL_CHIP[status]}>{status}</Chip>;
const dash = <Text step="s" tone="tertiary">—</Text>;
export const FlagChip = ({ on, label, tone }: { on: boolean; label: string; tone: ChipStyle }) =>
  on ? <Chip size="s" styleVariant={tone}>{label}</Chip> : dash;
export { dash };

const STAGE_CHIP: Record<string, ChipStyle> = { 'Complete deal': 'positive', Cancelled: 'negative', 'In service': 'info' };
export const StageChip = ({ stage }: { stage: string }) => <Chip size="s" styleVariant={STAGE_CHIP[stage] ?? 'default'}>{stage}</Chip>;

/** The Actions / Next step cell: the pill ticks the step off, its caret opens the step list. */
export function NextStepCell({ item, tones, update, onOpen }: {
  item: WorkItem; tones: Record<string, WorkflowTone>; update: (id: string, patch: Partial<WorkItem>) => void; onOpen: (id: string) => void;
}) {
  const [menu, setMenu] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  // The step list is a surface, and the cell clips overflow: pin it to the viewport under the pill (above it when there is no room).
  useLayoutEffect(() => {
    if (!menu || !anchor.current) { setPlace(null); return; }
    const a = anchor.current.getBoundingClientRect();
    const h = anchor.current.querySelector('.scalar-step-menu')?.getBoundingClientRect().height ?? 0;
    // Open on whichever side of the pill has more room, and scroll inside the menu when neither fits it.
    const below = window.innerHeight - a.bottom - 12;
    const above = a.top - 12;
    const down = h <= below || below >= above;
    const maxHeight = Math.max(160, down ? below : above);
    const shown = Math.min(h, maxHeight);
    setPlace({ top: down ? a.bottom + 4 : a.top - 4 - shown, left: Math.min(a.left, window.innerWidth - 308), maxHeight });
  }, [menu]);
  // Scrolling would leave a fixed menu behind: close it.
  useEffect(() => {
    if (!menu) return undefined;
    const close = () => setMenu(false);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, [menu]);
  const step = STEPS[item.step];
  const steps: StepMenuStep[] = STEPS.map((s, i) => ({
    id: String(i), label: s.label, tone: toneOf(s.label, tones, s.tone), state: i < item.step ? 'done' : i === item.step ? 'next' : 'pending',
  }));
  return (
    <div ref={anchor} style={{ position: 'relative', width: '100%' }}>
      <ActionPill
        size="s"
        fullWidth
        label={step?.label ?? 'All steps complete'}
        tone={step ? toneOf(step.label, tones, step.tone) : 'positive'}
        urgency={step ? dueUrgency(item.due, TODAY) : 'upcoming'}
        done={!step}
        followUp={step?.followUp}
        menuOpen={menu}
        onComplete={() => update(item.id, { step: item.step + 1, due: shiftIsoDate(item.due, 3) })}
        onMenuToggle={() => setMenu((m) => !m)}
      />
      {menu && (
        <div style={{ position: 'fixed', zIndex: 100, top: place?.top ?? 0, left: place?.left ?? 0, maxHeight: place?.maxHeight, overflowY: 'auto', borderRadius: radius.s, visibility: place ? 'visible' : 'hidden' }}>
        <StepMenu
          label={`${item.company} next step`}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- the menu mounts on open; APG moves focus to its first item
          autoFocus
          steps={steps}
          onSelectStep={(id) => { update(item.id, { step: Number(id) }); setMenu(false); }}
          onClose={() => setMenu(false)}
        >
          <StepMenuSection heading="Other">
            <StepMenuToggle checked={item.rush} onCheckedChange={(rush) => update(item.id, { rush })}>Model rush</StepMenuToggle>
            <StepMenuAction action="Open" onClick={() => { setMenu(false); onOpen(item.id); }}>Valuation</StepMenuAction>
          </StepMenuSection>
        </StepMenu>
        </div>
      )}
    </div>
  );
}

export const DueCell = ({ item, update }: { item: WorkItem; update: (id: string, patch: Partial<WorkItem>) => void }) => (
  <Cell><DueDatePill size="s" value={item.due} today={TODAY} onChange={(due) => update(item.id, { due })} /></Cell>
);
