/**
 * The repository over a backend-generated snapshot (`apps/product/snapshot`). It serves the same responses the
 * engine produced, read only: every write is refused, so a demo can never appear to save. Used where no API can run
 * (the Netlify demo). A file that is not there is `not-found`, as it is from the API.
 *
 *   snapshot/companies/<id>/<name>.json     valuation-summary, financials, cap-table, waterfall, documents, audit-log, daily-nav
 *   snapshot/firm/<name>.json               audit-log, users, comp-groups
 */
import { fail, kindFromStatus, ok, type Result } from '../../../core/build/index.js';
import type { ProductRepository } from './repository.js';

export interface SnapshotManifest {
  snapshotVersion: number;
  engineVersion: string;
  schemaVersion: number;
  asOf: string;
  companies: string[];
}

export const READ_ONLY_MESSAGE = 'This demo is read-only.';

export interface StaticRepositoryOptions { baseUrl?: string; fetchImpl?: typeof fetch; base: ProductRepository }

export function createStaticRepository(opts: StaticRepositoryOptions): ProductRepository {
  const { baseUrl = './snapshot', fetchImpl = fetch, base } = opts;
  const refuse = async () => fail('forbidden', READ_ONLY_MESSAGE);

  async function read<T>(path: string, marker: string): Promise<Result<T>> {
    let res: Response;
    try { res = await fetchImpl(`${baseUrl}/${path}`); }
    catch { return fail('unavailable', 'The demo data could not be loaded.'); }
    if (res.status === 404) return fail('not-found', 'The demo data has nothing for this.');
    if (!res.ok) return fail(kindFromStatus(res.status), `The demo data answered ${res.status}.`);
    try {
      const json: unknown = await res.json();
      // A catch-all rewrite can answer 200 with HTML; only a real body counts.
      const looksRight = Array.isArray(json) || (typeof json === 'object' && json !== null && (marker === '' || marker in json));
      return looksRight ? ok(json as T) : fail('not-found', 'The demo data has nothing for this.');
    } catch {
      return fail('not-found', 'The demo data has nothing for this.');
    }
  }
  const co = (id: string, name: string, marker = '') => read<never>(`companies/${encodeURIComponent(id)}/${name}.json`, marker);

  return {
    funds: base.funds,
    companies: base.companies,
    valuations: {
      summary: (id) => co(id, 'valuation-summary', 'valuation'),
      // A single approach's detail is not in the snapshot.
      approach: async () => fail('not-found', 'The demo data has nothing for this.'),
      updateApproach: refuse,
      updateScenario: refuse,
    },
    company: {
      financials: (id) => co(id, 'financials', 'periods'),
      capTable: (id) => co(id, 'cap-table', 'securities'),
      // Only the valuation's own equity value is in the snapshot; a requested one needs the engine.
      waterfall: (id, equity) => (equity === undefined ? co(id, 'waterfall', 'payouts') : refuse()),
      documents: (id) => co(id, 'documents'),
      auditLog: (id) => co(id, 'audit-log'),
      dailyNav: (id) => co(id, 'daily-nav'),
    },
    firm: {
      auditLog: () => read('firm/audit-log.json', ''),
      users: () => read('firm/users.json', ''),
      compGroups: () => read('firm/comp-groups.json', ''),
    },
  };
}
