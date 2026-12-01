import type { ScreenDef } from '../../../types.js';
import { routes } from '../../../routes.js';
import { AssignmentsTab, CurrentValuations, Models, Operations, PastValuations } from './Workboard.js';

/**
 * Prototype: the Workboard tool, built from the workboard-v2 file
 * (Figma mZ0cFiczRr3UCglYIO6Ot0, page "Workboard — Screens v2"). Frame ids are the file's own.
 */
const S = 'Workboard';
const st = (key: string, label: string, node: string, n: number) => ({ key, label, figmaNode: `proto:workboard:${n}`, section: `${S} (${node})` });
export const screens: ScreenDef[] = [
  {
    id: 'workboard.current',
    title: 'Workboard — Current Valuations',
    figmaPage: 'Prototype · workboard',
    route: routes.workboard.current,
    summary: 'See every open valuation, the next step it is on and when it is due; tick a step off, change it, or open the valuation. Also as a calendar, timeline or leaderboard.',
    component: CurrentValuations,
    states: [
      st('grid', 'Workboard — Current Valuations', '8:6642', 1),
      st('valuation', 'Workboard — Valuation dialog', '16:1513', 2),
      st('actions', 'Workboard — Actions panel open', '32:9267', 3),
      st('calendar', 'Workboard — Calendar (month)', '26:6269', 4),
      st('timeline', 'Workboard — Timeline', '26:7123', 5),
      st('leaderboard', 'Workboard — Leaderboard', '26:8091', 6),
      st('settings', 'Workboard — Settings', '26:9145', 7),
    ],
  },
  {
    id: 'workboard.past',
    title: 'Workboard — Past Valuations',
    figmaPage: 'Prototype · workboard',
    route: routes.workboard.past,
    summary: 'Look back at delivered valuations: model and deal outcome, final sent, team and fees.',
    component: PastValuations,
    states: [st('default', 'Workboard — Past Valuations', '25:4931', 8)],
  },
  {
    id: 'workboard.operations',
    title: 'Workboard — Operations',
    figmaPage: 'Prototype · workboard',
    route: routes.workboard.operations,
    summary: 'Spot what is blocked: unassigned models, waiting on client, in review and overdue next steps.',
    component: Operations,
    states: [st('default', 'Workboard — Operations', '25:6359', 9)],
  },
  {
    id: 'workboard.models',
    title: 'Workboard — Models',
    figmaPage: 'Prototype · workboard',
    route: routes.workboard.models,
    summary: 'Follow every model: status, team, preparer and reviewer, supporting due date, waiting and rush.',
    component: Models,
    states: [st('default', 'Workboard — Models', '25:8079', 10)],
  },
  {
    id: 'workboard.assignments',
    title: 'Workboard — Assignments',
    figmaPage: 'Prototype · workboard',
    route: routes.workboard.assignments,
    summary: 'Assign preparers and reviewers to several models at once.',
    component: AssignmentsTab,
    states: [
      st('empty', 'Workboard — Assignments (empty)', '38:8722', 11),
      st('project-list', 'Workboard — Assignments (project list)', '38:9272', 12),
      st('filled', 'Workboard — Assignments (filled)', '38:9852', 13),
    ],
  },
];
