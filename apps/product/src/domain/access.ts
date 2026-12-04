/**
 * Who may see or do what: roles, access levels and where a grant applies.
 *
 * Pure rules, no React. Screens ask `can(principal, 'edit', target)`; they never
 * compare role strings. The rules are an engineering reading (INFER) of how a
 * firm's access should work. Anything the product has not settled stays out of
 * here (P10).
 *
 * Model
 * - A **grant** is an access level on one scope: a firm, a fund or a company.
 * - A grant on a firm covers every fund and company in it; a grant on a fund
 *   covers that fund's companies. The effective level on a target is the highest
 *   level among the grants that cover it.
 * - A **role** is a label that also gates capabilities. A role can narrow what a
 *   grant allows (an Auditor never edits, a Limited Viewer never exports) but
 *   never widen it: no grant, no access.
 * - The Auditor view ("View as auditor") is read-only on every page (P8).
 *
 * VERIFY (do not build on these): who may change a valuation's status, and the
 * carve-outs for Full Access Viewer on non-primary cap table versions.
 */
import type { ViewAs } from './model.js';

export type Role =
  | 'firm-admin'
  | 'fund-admin'
  | 'analyst'
  | 'auditor'
  | 'full-access-viewer'
  | 'limited-viewer'
  | 'export-viewer'
  | 'document-viewer'
  | 'company-user';

export const ROLE_LABEL: Readonly<Record<Role, string>> = {
  'firm-admin': 'Firm Admin',
  'fund-admin': 'Fund Admin',
  analyst: 'Analyst',
  auditor: 'Auditor',
  'full-access-viewer': 'Full Access Viewer',
  'limited-viewer': 'Limited Viewer',
  'export-viewer': 'Export Viewer',
  'document-viewer': 'Document Viewer',
  'company-user': 'Company User',
};

/** Ordered: each level includes the ones before it. */
export type AccessLevel = 'view' | 'edit' | 'admin';
const RANK: Readonly<Record<AccessLevel, number>> = { view: 1, edit: 2, admin: 3 };

export type ScopeType = 'firm' | 'fund' | 'company';
export interface Scope { type: ScopeType; id: string }
export interface Grant { scope: Scope; level: AccessLevel }

export interface Principal {
  userId: string;
  role: Role;
  grants: readonly Grant[];
}

/** The thing being accessed: always say which firm, and the fund/company when it is one. */
export interface Target { firmId: string; fundId?: string; companyId?: string }

export type Capability = 'view' | 'edit' | 'export' | 'documents' | 'audit-log' | 'manage-users';

/** Roles that may edit at all (they must also hold an `edit` grant or better). */
export const EDITING_ROLES: readonly Role[] = ['firm-admin', 'fund-admin', 'analyst'];
/** Roles that may read the audit log. */
export const AUDIT_LOG_ROLES: readonly Role[] = ['firm-admin', 'fund-admin', 'analyst'];
/** Roles that may never export. */
const NO_EXPORT: readonly Role[] = ['limited-viewer', 'document-viewer'];
/** Roles that may never open documents. */
const NO_DOCUMENTS: readonly Role[] = ['limited-viewer'];

const covers = (g: Grant, t: Target): boolean => {
  switch (g.scope.type) {
    case 'firm': return g.scope.id === t.firmId;
    case 'fund': return t.fundId !== undefined && g.scope.id === t.fundId;
    case 'company': return t.companyId !== undefined && g.scope.id === t.companyId;
  }
};

/** The highest level any grant gives on the target, or undefined when none covers it. */
export function accessLevelFor(p: Principal, t: Target): AccessLevel | undefined {
  let best: AccessLevel | undefined;
  for (const g of p.grants) {
    if (covers(g, t) && (best === undefined || RANK[g.level] > RANK[best])) best = g.level;
  }
  return best;
}

const atLeast = (level: AccessLevel | undefined, need: AccessLevel) => level !== undefined && RANK[level] >= RANK[need];

export function can(p: Principal, capability: Capability, t: Target): boolean {
  const level = accessLevelFor(p, t);
  switch (capability) {
    case 'view': return atLeast(level, 'view');
    case 'edit': return atLeast(level, 'edit') && EDITING_ROLES.includes(p.role);
    case 'export': return atLeast(level, 'view') && !NO_EXPORT.includes(p.role);
    case 'documents': return atLeast(level, 'view') && !NO_DOCUMENTS.includes(p.role);
    case 'audit-log': return atLeast(level, 'view') && AUDIT_LOG_ROLES.includes(p.role);
    case 'manage-users': return atLeast(level, 'admin') && p.role === 'firm-admin';
  }
}

/**
 * Whether a page for this target must be read-only: the user may not edit, or
 * is viewing as an auditor (P8). Feed it to `useEditor({ readOnly })` and to the
 * page's disabled fieldset.
 */
export const isReadOnly = (p: Principal, t: Target, viewAs: ViewAs = 'analyst'): boolean =>
  viewAs === 'auditor' || p.role === 'auditor' || !can(p, 'edit', t);

/**
 * Keep only what the principal may view. A list a user cannot see is a
 * `forbidden` state, not an empty list: call this for filtering a mixed list,
 * and use `can(..., 'view')` first when the whole surface is off limits.
 */
export function visibleTo<T>(p: Principal, items: readonly T[], targetOf: (item: T) => Target): T[] {
  return items.filter((it) => can(p, 'view', targetOf(it)));
}

/** The level a role is given when it is made a firm-wide member with no finer grants. */
export const DEFAULT_LEVEL: Readonly<Record<Role, AccessLevel>> = {
  'firm-admin': 'admin',
  'fund-admin': 'edit',
  analyst: 'edit',
  auditor: 'view',
  'full-access-viewer': 'view',
  'limited-viewer': 'view',
  'export-viewer': 'view',
  'document-viewer': 'view',
  'company-user': 'view',
};

/** A principal holding one firm-wide grant at the role's default level. For prototypes and tests. */
export const firmMember = (userId: string, role: Role, firmId: string): Principal => ({
  userId, role, grants: [{ scope: { type: 'firm', id: firmId }, level: DEFAULT_LEVEL[role] }],
});
