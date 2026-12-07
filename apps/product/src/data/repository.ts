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
import {
  can, fail, ok, visibleTo,
  type ApproachDetailDto, type ApproachPatch, type AuditEntryDto, type CapTableDto, type CloneVersionBody, type CloneVersionDto, type CompGroupDto,
  type DocumentDto, type FinancialsDto, type NavPointDto, type Principal, type Result, type SavePositionsBody, type SaveSecuritiesBody,
  type ScenarioPatch, type Target, type UserDto, type ValuationSummaryDto, type VersionContext, type VersionsDto, type WaterfallDto,
} from '../../../core/build/index.js';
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
  /**
   * Valuations, computed by the backend engine. Money is in full units; every derived
   * figure is a `Value` (a number or an explained absence). A company the backend has no
   * valuation for is `not-found`, which a screen answers by falling back to its own data.
   * The memory repository has no valuations and refuses writes.
   */
  valuations: {
    summary(companyId: string): Promise<Result<ValuationSummaryDto>>;
    approach(valuationId: string, approachId: string): Promise<Result<ApproachDetailDto>>;
    updateApproach(valuationId: string, approachId: string, patch: ApproachPatch): Promise<Result<ValuationSummaryDto>>;
    updateScenario(valuationId: string, scenarioId: string, patch: ScenarioPatch): Promise<Result<ValuationSummaryDto>>;
  };
  /**
   * Per-company data derived by the backend engine. Every figure is a `Value`. A company the backend has no data
   * for is `not-found`; the memory repository has none of it.
   */
  company: {
    /** `ctx` names the measurement and versions; without it, the latest measurement and each first version. */
    financials(companyId: string, ctx?: VersionContext): Promise<Result<FinancialsDto>>;
    capTable(companyId: string, ctx?: VersionContext): Promise<Result<CapTableDto>>;
    /** At the valuation's weighted equity, or at `equity` where the backend can compute it (the read-only demo cannot). */
    waterfall(companyId: string, equity?: number, ctx?: VersionContext): Promise<Result<WaterfallDto>>;
    documents(companyId: string): Promise<Result<DocumentDto[]>>;
    auditLog(companyId: string): Promise<Result<AuditEntryDto[]>>;
    dailyNav(companyId: string): Promise<Result<NavPointDto[]>>;
  };
  /** The measurement and each kind of version a company has, and Save as New Version. */
  versions: {
    list(companyId: string, measurement?: string): Promise<Result<VersionsDto>>;
    clone(companyId: string, body: CloneVersionBody): Promise<Result<CloneVersionDto>>;
  };
  /**
   * Whole-document saves. Each quotes the `revision` it read; a stale one is a `conflict` and changes nothing. The answer
   * is the recomputed cap table. The memory repository and the read-only demo refuse them.
   */
  capTables: {
    saveSecurities(companyId: string, key: string, body: SaveSecuritiesBody): Promise<Result<CapTableDto>>;
    saveOwnership(companyId: string, key: string, body: SavePositionsBody): Promise<Result<CapTableDto>>;
  };
  firm: {
    auditLog(): Promise<Result<AuditEntryDto[]>>;
    users(): Promise<Result<UserDto[]>>;
    compGroups(): Promise<Result<CompGroupDto[]>>;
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

/** The in-memory repository has none of the backend's derived data. */
const absentFromMemory = async (): Promise<Result<never>> => fail('not-found', 'The in-memory data has none of the backend\'s derived data.');

const refuseWrite = async (): Promise<Result<never>> => fail('forbidden', 'Editing needs the backend. Start it with: npm run dev:full');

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
    company: {
      financials: absentFromMemory, capTable: absentFromMemory, waterfall: absentFromMemory,
      documents: absentFromMemory, auditLog: absentFromMemory, dailyNav: absentFromMemory,
    },
    firm: { auditLog: absentFromMemory, users: absentFromMemory, compGroups: absentFromMemory },
    versions: { list: absentFromMemory, clone: refuseWrite },
    capTables: { saveSecurities: refuseWrite, saveOwnership: refuseWrite },
    valuations: {
      summary: absentFromMemory,
      approach: absentFromMemory,
      async updateApproach() {
        return fail('forbidden', 'Editing needs the backend. Start it with: npm run dev:full');
      },
      async updateScenario() {
        return fail('forbidden', 'Editing needs the backend. Start it with: npm run dev:full');
      },
    },
  };
}
