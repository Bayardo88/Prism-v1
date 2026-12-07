/**
 * The repository over the local backend (`apps/backend`). Same contract as the memory
 * repository; the screen cannot tell them apart. A network failure or a non-JSON answer
 * (for example an HTML page from a catch-all rewrite) is `unavailable`, and is reported
 * through `onUnavailable` so the app can show its connection state.
 */
import { fail, kindFromStatus, ok, type Problem, type Result } from '../../../core/build/index.js';
import type { FundRecord } from './db.js';
import { createMemoryRepository, type ProductRepository } from './repository.js';

export interface HttpRepositoryOptions {
  baseUrl?: string;
  /** The role the backend treats this browser as: a local role switch, not sign-in. */
  principal?: string;
  fetchImpl?: typeof fetch;
  onUnavailable?: (problem: Problem) => void;
  onAvailable?: () => void;
  /** Companies and funds are still served from the seeded records in M1. */
  base: ProductRepository;
}

export interface HealthBody { service: string; version: number; engineVersion: string }
const isHealth = (b: unknown): b is HealthBody =>
  typeof b === 'object' && b !== null && (b as HealthBody).service === 'scalar-backend' && typeof (b as HealthBody).version === 'number';

/** Is the API there? Validates the body shape and gives up after `timeoutMs`. */
export async function probeBackend(baseUrl = '', fetchImpl: typeof fetch = fetch, timeoutMs = 1500): Promise<HealthBody | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${baseUrl}/api/health`, { signal: ctl.signal });
    if (!res.ok) return null;
    const body: unknown = await res.json();
    return isHealth(body) ? body : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** `?a=1&b=2` from the defined values, or nothing. */
const query = (params: Record<string, string | undefined>): string => {
  const q = Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${encodeURIComponent(v as string)}`);
  return q.length ? `?${q.join('&')}` : '';
};

export function createHttpRepository(opts: HttpRepositoryOptions): ProductRepository {
  const { baseUrl = '', principal = 'analyst', fetchImpl = fetch, base } = opts;

  async function call<T>(method: string, path: string, body?: unknown): Promise<Result<T>> {
    let res: Response;
    try {
      res = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers: { 'x-principal': principal, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      return unavailable();
    }
    // A gateway error (the dev proxy answers 502 when the API is down) is "unreachable", not an answer.
    if (res.status === 502 || res.status === 503 || res.status === 504) return unavailable();
    let json: unknown;
    try { json = await res.json(); } catch { return unavailable(); }
    opts.onAvailable?.();
    if (res.ok) return ok(json as T);
    const problem = (json as { problem?: Problem } | null)?.problem;
    if (problem && typeof problem.kind === 'string') return { ok: false, problem };
    return fail(kindFromStatus(res.status), `The backend answered ${res.status}.`);
  }

  function unavailable(): Result<never> {
    const r = fail('unavailable', 'The backend is not reachable.');
    if (!r.ok) opts.onUnavailable?.(r.problem);
    return r;
  }

  return {
    funds: base.funds,
    companies: base.companies,
    versions: {
      list: (id, measurement) => call('GET', `/api/companies/${encodeURIComponent(id)}/versions${query({ measurement })}`),
      clone: (id, body) => call('POST', `/api/companies/${encodeURIComponent(id)}/versions`, body),
    },
    capTables: {
      saveSecurities: (id, key, body) => call('PUT', `/api/companies/${encodeURIComponent(id)}/cap-tables/${encodeURIComponent(key)}/securities`, body),
      saveOwnership: (id, key, body) => call('PUT', `/api/companies/${encodeURIComponent(id)}/cap-tables/${encodeURIComponent(key)}/ownership`, body),
    },
    company: {
      financials: (id, ctx) => call('GET', `/api/companies/${encodeURIComponent(id)}/financials${query({ ...ctx })}`),
      capTable: (id, ctx) => call('GET', `/api/companies/${encodeURIComponent(id)}/cap-table${query({ ...ctx })}`),
      waterfall: (id, equity, ctx) => call('GET', `/api/companies/${encodeURIComponent(id)}/waterfall${query({ equity: equity === undefined ? undefined : String(equity), ...ctx })}`),
      documents: (id) => call('GET', `/api/companies/${encodeURIComponent(id)}/documents`),
      auditLog: (id) => call('GET', `/api/companies/${encodeURIComponent(id)}/audit-log`),
      dailyNav: (id) => call('GET', `/api/companies/${encodeURIComponent(id)}/daily-nav`),
    },
    firm: {
      auditLog: () => call('GET', '/api/audit-log'),
      users: () => call('GET', '/api/users'),
      compGroups: () => call('GET', '/api/comp-groups'),
    },
    valuations: {
      summary: (companyId) => call('GET', `/api/companies/${encodeURIComponent(companyId)}/valuation-summary`),
      approach: (v, a) => call('GET', `/api/valuations/${encodeURIComponent(v)}/approaches/${encodeURIComponent(a)}`),
      updateApproach: (v, a, patch) => call('PATCH', `/api/valuations/${encodeURIComponent(v)}/approaches/${encodeURIComponent(a)}`, patch),
      updateScenario: (v, s, patch) => call('PATCH', `/api/valuations/${encodeURIComponent(v)}/scenarios/${encodeURIComponent(s)}`, patch),
    },
  };
}

export type { FundRecord };
export { createMemoryRepository };
