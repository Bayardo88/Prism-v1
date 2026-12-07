/**
 * The HTTP API as one pure function: a request in, a response out. The Node
 * server wraps it; another host could wrap it too. No sockets in here.
 *
 *   GET   /api/health
 *   GET   /api/companies/:id/valuation-summary
 *   GET   /api/companies/:id/versions[?measurement=]
 *   GET   /api/companies/:id/financials | cap-table | waterfall[?equity=N]    all take ?measurement=&financial=&capTable=
 *   GET   /api/companies/:id/documents | audit-log | daily-nav
 *   PUT   /api/companies/:id/cap-tables/:key/securities   { revision, securities, measurement? }   replace-set
 *   PUT   /api/companies/:id/cap-tables/:key/ownership    { revision, positions, measurement? }    replace-set
 *   POST  /api/companies/:id/versions                     { kind, fromKey, name, measurement? }    Save as New Version
 *   GET   /api/valuations/:id/approaches/:approachId
 *   GET   /api/users | /api/audit-log | /api/comp-groups
 *   PATCH /api/valuations/:id/approaches/:approachId   { weight?, calibrated?, scenarioId? }
 *   PATCH /api/valuations/:id/scenarios/:scenarioId    { probability }
 *
 * The principal comes from the `x-principal` header: a role name, or `none`. It is a
 * LOCAL ROLE SWITCH for demos, not authentication. The server binds to loopback only.
 */
import { firmMember, type Principal, type ProblemKind, type Result, type Role } from '../../../core/build/index.js';
import type { Db } from '../db.js';
import { DEMO_FIRM_ID } from '../seed.js';
import { approachDetail } from '../services/approaches.js';
import { auditLog, compGroups, dailyNav, documents, users } from '../services/admin.js';
import { capTable, financials, waterfallFor } from '../services/company.js';
import { listVersions, type VersionQuery } from '../services/versions.js';
import { cloneVersion, saveOwnership, saveSecurities } from '../services/write.js';
import { updateApproach, updateScenario, valuationSummary } from '../services/valuations.js';

export const SERVICE_NAME = 'scalar-backend';
export const API_VERSION = 1;
/** Bump when an engine rule changes: snapshots record it. */
export const ENGINE_VERSION = '1';

export interface ApiRequest { method: string; path: string; query?: Record<string, string>; headers: Record<string, string | undefined>; body?: unknown }
export interface ApiResponse { status: number; body: unknown }

const ROLES: readonly Role[] = [
  'firm-admin', 'fund-admin', 'analyst', 'auditor', 'full-access-viewer', 'limited-viewer', 'export-viewer', 'document-viewer', 'company-user',
];

/** `x-principal: auditor` → an auditor of the demo firm. `none` → nobody (no grants). Default: analyst. */
export function principalFrom(header: string | undefined): Principal {
  const v = (header ?? 'analyst').trim().toLowerCase();
  if (v === 'none') return { userId: 'nobody', role: 'limited-viewer', grants: [] };
  const role = ROLES.find((r) => r === v) ?? 'analyst';
  return firmMember(`demo-${role}`, role, DEMO_FIRM_ID);
}

const STATUS: Record<ProblemKind, number> = {
  validation: 422, forbidden: 403, 'not-found': 404, conflict: 409, unavailable: 503, server: 500,
};

const send = <T,>(r: Result<T>): ApiResponse =>
  r.ok ? { status: 200, body: r.data } : { status: STATUS[r.problem.kind], body: { problem: r.problem } };

export function handle(db: Db, req: ApiRequest): ApiResponse {
  const principal = principalFrom(req.headers['x-principal']);
  const path = req.path.replace(/\/+$/, '');
  let m: RegExpMatchArray | null;

  if (req.method === 'GET' && path === '/api/health') {
    return { status: 200, body: { service: SERVICE_NAME, version: API_VERSION, engineVersion: ENGINE_VERSION } };
  }
  if (req.method === 'GET' && (m = path.match(/^\/api\/companies\/([^/]+)\/valuation-summary$/))) {
    return send(valuationSummary(db, principal, decodeURIComponent(m[1]!)));
  }
  if (req.method === 'GET' && (m = path.match(/^\/api\/companies\/([^/]+)\/versions$/))) {
    return send(listVersions(db, principal, decodeURIComponent(m[1]!), req.query?.measurement));
  }
  if (req.method === 'PUT' && (m = path.match(/^\/api\/companies\/([^/]+)\/cap-tables\/([^/]+)\/(securities|ownership)$/))) {
    const [id, key] = [decodeURIComponent(m[1]!), decodeURIComponent(m[2]!)];
    return send(m[3] === 'securities'
      ? saveSecurities(db, principal, id, key, (req.body ?? {}) as never)
      : saveOwnership(db, principal, id, key, (req.body ?? {}) as never));
  }
  if (req.method === 'POST' && (m = path.match(/^\/api\/companies\/([^/]+)\/versions$/))) {
    return send(cloneVersion(db, principal, decodeURIComponent(m[1]!), (req.body ?? {}) as never));
  }
  if (req.method === 'GET' && (m = path.match(/^\/api\/companies\/([^/]+)\/(financials|cap-table|waterfall|documents|audit-log|daily-nav)$/))) {
    const id = decodeURIComponent(m[1]!);
    const ctx: VersionQuery = { measurement: req.query?.measurement, financial: req.query?.financial, capTable: req.query?.capTable };
    switch (m[2]) {
      case 'financials': return send(financials(db, principal, id, ctx));
      case 'cap-table': return send(capTable(db, principal, id, ctx));
      case 'waterfall': return send(waterfallFor(db, principal, id, req.query?.equity === undefined ? undefined : Number(req.query.equity), ctx));
      case 'documents': return send(documents(db, principal, id));
      case 'audit-log': return send(auditLog(db, principal, id));
      default: return send(dailyNav(db, principal, id));
    }
  }
  if (req.method === 'GET' && (m = path.match(/^\/api\/valuations\/([^/]+)\/approaches\/([^/]+)$/))) {
    return send(approachDetail(db, principal, decodeURIComponent(m[1]!), decodeURIComponent(m[2]!)));
  }
  if (req.method === 'GET' && path === '/api/users') return send(users(db, principal));
  if (req.method === 'GET' && path === '/api/audit-log') return send(auditLog(db, principal));
  if (req.method === 'GET' && path === '/api/comp-groups') return send(compGroups(db, principal));
  if (req.method === 'PATCH' && (m = path.match(/^\/api\/valuations\/([^/]+)\/approaches\/([^/]+)$/))) {
    return send(updateApproach(db, principal, decodeURIComponent(m[1]!), decodeURIComponent(m[2]!), (req.body ?? {}) as object));
  }
  if (req.method === 'PATCH' && (m = path.match(/^\/api\/valuations\/([^/]+)\/scenarios\/([^/]+)$/))) {
    const b = (req.body ?? {}) as { probability?: number | null };
    if (!('probability' in b)) {
      return { status: 422, body: { problem: { kind: 'validation', message: 'The change is not valid.', fields: { probability: ['Probability is required.'] }, retryable: false } } };
    }
    return send(updateScenario(db, principal, decodeURIComponent(m[1]!), decodeURIComponent(m[2]!), { probability: b.probability ?? null }));
  }
  return { status: 404, body: { problem: { kind: 'not-found', message: 'No such endpoint.', retryable: false } } };
}
