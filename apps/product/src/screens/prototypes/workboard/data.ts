/**
 * Workboard prototype data, shaped after the workboard-v2 sample rows (Figma
 * file mZ0cFiczRr3UCglYIO6Ot0). Illustrative: the real board reads the
 * engagement system. Dates are offsets from today so every urgency
 * (overdue · today · upcoming) is always on screen.
 */
import { shiftIsoDate, toIsoDate, type WorkflowTone } from '@scalar/design-system';
import { companies } from '../../../data/fixtures.js';

export const TODAY = toIsoDate(new Date());

/** The next steps a valuation moves through (Actions panel v2, in order). The tone is the default of Settings › Next-step colours. */
export interface Step { label: string; tone: WorkflowTone; followUp?: boolean }
export const STEPS: Step[] = [
  { label: 'Send Onboarding to Client', tone: 'brand' },
  { label: 'Follow-up on Docs', tone: 'brand', followUp: true },
  { label: 'Assign Model (Other Analyst)', tone: 'ai' },
  { label: 'Prepare Model', tone: 'brand' },
  { label: 'Review Model', tone: 'brand' },
  { label: 'Review Draft and Send to Client', tone: 'warning' },
  { label: 'Follow-up on Draft', tone: 'warning', followUp: true },
  { label: 'Assign Final Report', tone: 'warning' },
  { label: 'Send Final Report', tone: 'brand' },
];
/** Settings only offers these tones: contrast passes in Light and Dark (read-me D1). */
export const TONE_CHOICES: { value: WorkflowTone; label: string }[] = [
  { value: 'brand', label: 'Brand' },
  { value: 'ai', label: 'AI' },
  { value: 'warning', label: 'Yellow' },
];

export const TEAM = [
  'Alex Thompson', 'Jordan Lee', 'Taylor Morgan', 'Casey Rivera', 'Jamie Parker', 'Riley Bennett', 'Skylar Reed',
  'Morgan Taylor', 'Drew Carter', 'Avery James', 'Quinn Foster', 'Liam Johnson', 'Olivia Garcia', 'Michael Johnson',
];
export const initialsOf = (name: string) => name.split(' ').map((p) => p[0]).join('');

export const MODEL_STATUSES = ['Draft', 'Review', 'In-Process USA', 'In-Process ARG', 'Final', 'Complete'] as const;
export type ModelStatus = (typeof MODEL_STATUSES)[number];
export const DEAL_STAGES = ['Complete deal', 'Cancelled', 'In service'] as const;

const pick = <T,>(xs: readonly T[], i: number) => xs[i % xs.length]!;
const US = (iso: string) => { const [y, m, d] = iso.split('-'); return `${m}/${d}/${y}`; };
export const usDate = US;

export interface WorkItem {
  id: string;
  company: string;
  /** Index into STEPS of the next step. */
  step: number;
  /** ISO due date of the next step. */
  due: string;
  note: string;
  consultant: string;
  manager: string;
  valuationDate: string;
  created: string;
  dealName: string;
  deal: number;
  dealDue: number;
  fee: number;
  dealStage: (typeof DEAL_STAGES)[number];
  modelStatus: ModelStatus;
  team: 'ARG' | 'SLC';
  preparer: string;
  reviewer: string;
  waitingOn: string;
  waiting: boolean;
  rush: boolean;
  finalSent: string;
  comments: number;
  tags: string[];
}

const DUE = [-5, -3, -1, 0, 0, 2, 2, 5, 9, -6, 12, 16, 23, 3, 1, -2, 7, 11, 14, 20, 4, 6, 8, 13];
const NOTES = ['A brief note.', "Don't forget this.", 'Quick reminder.', 'A little note for…', 'A small reminder.', 'Keep this in mind.', 'Just a heads up.', 'Note this down.'];
const WAITING_ON = ['—', 'Client docs', '—', 'Reviewer', 'Cap table', '—'];

export const WORK_ITEMS: WorkItem[] = companies.slice(0, 24).map((c, i) => ({
  id: c.id,
  company: c.name,
  step: i % STEPS.length,
  due: shiftIsoDate(TODAY, DUE[i] ?? 3),
  note: pick(NOTES, i),
  consultant: pick(TEAM, i + 1),
  manager: pick(TEAM, i + 3),
  valuationDate: shiftIsoDate(TODAY, -(20 + i * 3)),
  created: shiftIsoDate(TODAY, -(60 + i * 2)),
  dealName: 'Insight Venture…',
  deal: 24_000_143,
  dealDue: 43_986_467,
  fee: 2_200 + i * 350,
  dealStage: pick(DEAL_STAGES, i % 5 === 3 ? 1 : 0),
  modelStatus: pick(MODEL_STATUSES, i),
  team: i % 2 ? 'SLC' : 'ARG',
  preparer: pick(TEAM, i),
  reviewer: pick(TEAM, i + 7),
  waitingOn: pick(WAITING_ON, i),
  waiting: i % 4 === 2,
  rush: i % 5 === 3,
  finalSent: shiftIsoDate(TODAY, -(8 + i * 2)),
  comments: i % 4,
  tags: i % 3 === 0 ? ['409A', 'ASC 820'] : ['409A'],
}));

/** Past valuations: delivered, so no next step. */
export const PAST_ITEMS = WORK_ITEMS.slice(0, 16).map((w, i) => ({
  ...w,
  modelStatus: (i % 5 === 4 ? 'Final' : 'Complete') as ModelStatus,
  dealStage: (i % 5 === 3 ? 'Cancelled' : 'Complete deal') as (typeof DEAL_STAGES)[number],
}));

/** Leaderboard (Figma 26:8091). */
export const LEADERS = TEAM.slice(0, 10).map((name, i) => ({
  rank: i + 1,
  name,
  delivered: [18, 16, 15, 13, 12, 11, 10, 9, 8, 7][i]!,
  onTime: [96, 94, 92, 90, 88, 86, 85, 82, 80, 78][i]!,
  days: [6.2, 6.8, 7.1, 7.4, 7.9, 8.3, 8.5, 9.0, 9.4, 9.9][i]!,
  reviewed: [14, 12, 11, 9, 10, 8, 7, 6, 5, 4][i]!,
  overdue: [0, 1, 0, 2, 1, 3, 2, 4, 3, 5][i]!,
}));
