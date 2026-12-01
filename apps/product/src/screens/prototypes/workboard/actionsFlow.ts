/**
 * The logic behind the Valuation dialog's Actions dropdown (workboard-v2 38:10496).
 *
 * The dialog's checklist is one ordered process. The header button always names the
 * next action in line; the Status chip says where the valuation is overall:
 *   nothing done → "Pending" · some done → "In progress" · everything settled → "Complete".
 * Assigning the model has three ways (Argentina, Other Analyst, No Support): doing one
 * makes the other two unnecessary ("skipped", counted as settled).
 *
 * Pure functions only: the dialog owns the state and the timing of the animation.
 */
import { STEPS } from './data.js';

export const ACTION_STEPS = [
  'Send Onboarding to Client',
  'Prepare Model',
  'Review Model',
  'Assign Model (Argentina)',
  'Assign Model (Other Analyst)',
  'Assign Model (No Support)',
  'Review Draft and Send to Client',
  'Assign Final Report',
  'Save Final Report',
  'Send Final Report',
] as const;
export type ActionStep = (typeof ACTION_STEPS)[number];

/** Three ways to assign the model; one is enough. */
export const ASSIGN_MODEL: readonly string[] = ['Assign Model (Argentina)', 'Assign Model (Other Analyst)', 'Assign Model (No Support)'];

export type ValuationStatus = 'Pending' | 'In progress' | 'Complete';

/** Steps made unnecessary by what is done: the other two ways of assigning the model. */
export function skippedOf(done: readonly string[]): string[] {
  const taken = ASSIGN_MODEL.find((l) => done.includes(l));
  return taken ? ASSIGN_MODEL.filter((l) => l !== taken) : [];
}

export const isSettled = (label: string, done: readonly string[]) => done.includes(label) || skippedOf(done).includes(label);

/** The first action still open, in process order; `null` once everything is settled. */
export function firstOpen(done: readonly string[]): string | null {
  return ACTION_STEPS.find((l) => !isSettled(l, done)) ?? null;
}

/**
 * The next action in line once `label` is done: the first open action after it, else the first open one
 * overall (an earlier step left behind), else `null`.
 */
export function nextAfter(label: string, done: readonly string[]): string | null {
  const i = ACTION_STEPS.indexOf(label as ActionStep);
  return ACTION_STEPS.slice(i + 1).find((l) => !isSettled(l, done)) ?? firstOpen(done);
}

export function statusOf(done: readonly string[]): ValuationStatus {
  if (done.length === 0) return 'Pending';
  return firstOpen(done) === null ? 'Complete' : 'In progress';
}

/** Ticks an action on or off. Un-ticking one also forgets the assign-model choice it caused. */
export function toggled(done: readonly string[], label: string): string[] {
  return done.includes(label) ? done.filter((l) => l !== label) : [...done, label];
}

/** Where a grid row's next step puts the dialog: everything before it is done. Not started → nothing. */
const ROW_TO_ACTION: Record<string, ActionStep> = {
  'Follow-up on Docs': 'Prepare Model',
  'Follow-up on Draft': 'Assign Final Report',
};
export function doneFromRow(rowStepIndex: number): string[] {
  const label = STEPS[rowStepIndex]?.label;
  if (!label) return [...ACTION_STEPS];
  const at = ACTION_STEPS.indexOf((ROW_TO_ACTION[label] ?? label) as ActionStep);
  if (at <= 0) return [];
  const before = ACTION_STEPS.slice(0, at).filter((l) => !ASSIGN_MODEL.includes(l));
  // Past the model assignment means the analyst was assigned.
  return at > ACTION_STEPS.indexOf('Assign Model (Other Analyst)') ? [...before, 'Assign Model (Other Analyst)'] : before;
}

/** The grid row's step for an action, when the grid has one (it has no Argentina / No Support / Save Final Report). */
export function rowStepOf(label: string | null): number | undefined {
  if (label === null) return STEPS.length;
  const i = STEPS.findIndex((s) => s.label === label);
  return i < 0 ? undefined : i;
}
