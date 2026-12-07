/** The audit trail a write leaves: who, what, when. Mapped from the principal's role (demo principals have no user row). */
import type { Principal } from '../../../core/build/index.js';
import type { Db } from '../db.js';

/** Which seeded user stands for each editing role. */
const USER_FOR_ROLE: Record<string, string> = { 'firm-admin': 'u-bayardo', 'fund-admin': 'u-morgan', analyst: 'u-avery' };

export function audit(db: Db, p: Principal, companyId: string, action: string, entity: string, now = new Date()): void {
  const id = `${companyId}-aud-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  db.prepare('INSERT INTO audit_log (id, company_id, user_id, action, entity, at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, companyId, USER_FOR_ROLE[p.role] ?? 'u-avery', action, entity, now.toISOString());
}
