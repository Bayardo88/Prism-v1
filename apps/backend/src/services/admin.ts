/** Supporting data: documents, the audit trail, users, comparable groups and daily NAV. Gated by the shared access rules. */
import {
  can, fail, ok, type AuditEntryDto, type CompGroupDto, type DocumentDto, type NavPointDto, type Principal, type Result, type UserDto,
} from '../../../core/build/index.js';
import type { Db } from '../db.js';
import { DEMO_FIRM_ID } from '../seed.js';
import { company, targetOf } from './data.js';

export function documents(db: Db, p: Principal, companyId: string): Result<DocumentDto[]> {
  const c = company(db, p, companyId);
  if (!c.ok) return c;
  if (!can(p, 'documents', targetOf(c.data))) return fail('forbidden', 'You do not have access to documents.');
  const rows = db.prepare('SELECT * FROM documents WHERE company_id = ? ORDER BY added_on DESC, id').all(companyId) as unknown as Array<Record<string, string | number>>;
  return ok(rows.map((r) => ({ id: r.id as string, companyId: r.company_id as string, name: r.name as string, kind: r.kind as string, addedOn: r.added_on as string, sizeKb: r.size_kb as number, status: r.status as string })));
}

/** One company's trail, or (no company) the whole firm's. */
export function auditLog(db: Db, p: Principal, companyId?: string): Result<AuditEntryDto[]> {
  if (companyId !== undefined) {
    const c = company(db, p, companyId);
    if (!c.ok) return c;
    if (!can(p, 'audit-log', targetOf(c.data))) return fail('forbidden', 'You do not have access to the audit log.');
  } else if (!can(p, 'audit-log', { firmId: DEMO_FIRM_ID })) {
    return fail('forbidden', 'You do not have access to the audit log.');
  }
  const sql = `SELECT a.id, a.company_id, c.name AS company_name, a.user_id, u.name AS user_name, a.action, a.entity, a.at
    FROM audit_log a JOIN users u ON u.id = a.user_id LEFT JOIN companies c ON c.id = a.company_id
    ${companyId !== undefined ? 'WHERE a.company_id = ?' : ''} ORDER BY a.at DESC, a.id`;
  const rows = (companyId !== undefined ? db.prepare(sql).all(companyId) : db.prepare(sql).all()) as unknown as Array<Record<string, string | null>>;
  return ok(rows.map((r) => ({ id: r.id!, companyId: r.company_id ?? null, companyName: r.company_name ?? null, userId: r.user_id!, userName: r.user_name!, action: r.action!, entity: r.entity!, at: r.at! })));
}

export function users(db: Db, p: Principal): Result<UserDto[]> {
  if (!can(p, 'manage-users', { firmId: DEMO_FIRM_ID })) return fail('forbidden', 'You do not have access to user management.');
  const rows = db.prepare('SELECT * FROM users ORDER BY name').all() as unknown as Array<{ id: string; name: string; email: string; role: string }>;
  const grants = db.prepare('SELECT * FROM grants').all() as unknown as Array<{ user_id: string; scope_type: string; scope_id: string; level: string }>;
  return ok(rows.map((u) => ({ ...u, grants: grants.filter((g) => g.user_id === u.id).map((g) => ({ scopeType: g.scope_type, scopeId: g.scope_id, level: g.level })) })));
}

export function compGroups(db: Db, p: Principal): Result<CompGroupDto[]> {
  if (!can(p, 'view', { firmId: DEMO_FIRM_ID })) return fail('forbidden', 'You do not have access to this firm.');
  const groups = db.prepare('SELECT * FROM comp_groups ORDER BY name').all() as unknown as Array<{ id: string; name: string }>;
  const members = db.prepare('SELECT m.group_id, c.id, c.name FROM comp_group_members m JOIN companies c ON c.id = m.company_id ORDER BY c.name').all() as unknown as Array<{ group_id: string; id: string; name: string }>;
  return ok(groups.map((g) => ({ id: g.id, name: g.name, companies: members.filter((m) => m.group_id === g.id).map((m) => ({ id: m.id, name: m.name })) })));
}

export function dailyNav(db: Db, p: Principal, companyId: string): Result<NavPointDto[]> {
  const c = company(db, p, companyId);
  if (!c.ok) return c;
  const rows = db.prepare('SELECT date, nav_per_share FROM daily_nav WHERE company_id = ? ORDER BY date').all(companyId) as unknown as Array<{ date: string; nav_per_share: number }>;
  if (rows.length === 0) return fail('not-found', 'This company has no daily NAV.');
  return ok(rows.map((r) => ({ date: r.date, navPerShare: r.nav_per_share })));
}
