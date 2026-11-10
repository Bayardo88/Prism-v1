import type { ScreenDef } from '../../../types.js';
import { routes } from '../../../routes.js';
import { RequestTemplates } from './RequestTemplates.js';

/** Prototype: the firm's request templates (stakeholder feedback, Nov 2026). */
export const screens: ScreenDef[] = [
  {
    id: 'admin.request-templates',
    title: 'Request Templates',
    figmaPage: 'Prototype · Request templates',
    route: routes.admin.requestTemplates,
    summary: 'Maintain the request lists a firm’s analysts start an Information Request from. A Scalar super user can edit every firm’s.',
    component: RequestTemplates,
    states: [
      { key: 'default', label: 'Request Templates — firm admin (own firm)', figmaNode: 'proto:request-templates:1', section: 'Request Templates' },
      { key: 'super-user', label: 'Request Templates — Scalar super user (Firm filter, any firm)', figmaNode: 'proto:request-templates:2', section: 'Request Templates' },
    ],
  },
];
