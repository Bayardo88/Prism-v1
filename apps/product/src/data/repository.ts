/**
 * The data-access seam. Screens that load records ask a `ProductRepository`;
 * they never import seed data directly. Every call:
 *
 * - is asynchronous and returns a `Result` (`ok` data, or a `Problem`), so a
 *   screen handles loading, forbidden, empty and failure the same way it will
 *   when the storage becomes a real API;
 * - is scoped to a principal: records the principal may not view are left out,
 *   and a surface the principal may not open at all is `forbidden`, never an
 *   empty list (P8, §5);
 * - returns every row. There is no paging (R15).
 *
 * `createMemoryRepository` serves the seeded prototype database. A real API
 * adapter implements the same interface; nothing above it changes.
 *
 *   const repo = createMemoryRepository({ firmId: firm.id, principal });
 *   const r = useResource(() => repo.companies.list({ fundId: 'vip' }), ['vip']);
 */
import { fail, ok, type Result } from '../domain/errors.js';
import { can, visibleTo, type Principal, type Target } from '../domain/access.js';
import { db as seedDb, type CompanyRecord, type FundRecord } from './db.js';

export interface CompanyQuery {
  fundId?: string;
  /** Name, sector or industry. */
  query?: string;
  status?: CompanyRecord['status'];
  valuationStatus?: CompanyRecord['valuationStatus'];
}

export interface ProductRepository {
  funds: { list(): Promise<Result<FundRecord[]>> };
  companies: {
    list(q?: CompanyQuery): Promise<Result<CompanyRecord[]>>;
    get(id: string): Promise<Result<CompanyRecord>>;
  };
}

/** The slice of the seed database the memory repository reads. Swap it in tests. */
export interface SeedSource {
  companies: Pick<typeof seedDb.companies, 'all' | 'byId' | 'search' | 'where'>;
  funds: Pick<typeof seedDb.funds, 'all' | 'byId'>;
}

export interface MemoryRepositoryOptions {
  firmId: string;
  principal: Principal;
  /** Simulated latency in ms, to exercise loading states. Default 0. */
  delayMs?: number;
  source?: SeedSource;
}

const wait = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve());

export function createMemoryRepository(opts: MemoryRepositoryOptions): ProductRepository {
  const { firmId, principal, delayMs = 0, source = seedDb } = opts;
  const targetOf = (c: CompanyRecord): Target => ({ firmId, fundId: c.fundId, companyId: c.id });
  const firmTarget: Target = { firmId };

  return {
    funds: {
      async list() {
        await wait(delayMs);
        if (!can(principal, 'view', firmTarget)) return fail('forbidden', 'You do not have access to this firm.');
        return ok([...source.funds.all()]);
      },
    },
    companies: {
      async list(q = {}) {
        await wait(delayMs);
        const base = q.query?.trim() ? source.companies.search(q.query, Number.MAX_SAFE_INTEGER) : source.companies.all();
        const filtered = base.filter((c) =>
          (q.fundId === undefined || c.fundId === q.fundId)
          && (q.status === undefined || c.status === q.status)
          && (q.valuationStatus === undefined || c.valuationStatus === q.valuationStatus));
        // A principal who can see nothing in the firm has no access, which is not the same as no companies.
        const anyAccess = source.companies.all().some((c) => can(principal, 'view', targetOf(c)));
        if (!anyAccess) return fail('forbidden', 'You do not have access to any company in this firm.');
        return ok(visibleTo(principal, filtered, targetOf));
      },
      async get(id) {
        await wait(delayMs);
        const c = source.companies.byId(id);
        if (!c) return fail('not-found', 'That company does not exist.');
        // Hidden from this user reads as absent, not as a different error (INFER).
        if (!can(principal, 'view', targetOf(c))) return fail('not-found', 'That company does not exist.');
        return ok(c);
      },
    },
  };
}
