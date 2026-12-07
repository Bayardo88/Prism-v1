/**
 * The repository over a backend-generated snapshot (`apps/product/snapshot`). It serves
 * the same responses the engine produced, read only: every write is refused, so a demo
 * can never appear to save. Used where no API can run (the Netlify demo).
 */
import { fail, kindFromStatus, ok, type Result, type ValuationSummaryDto } from '../../../core/build/index.js';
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

  async function summary(companyId: string): Promise<Result<ValuationSummaryDto>> {
    let res: Response;
    try { res = await fetchImpl(`${baseUrl}/companies/${encodeURIComponent(companyId)}/valuation-summary.json`); }
    catch { return fail('unavailable', 'The demo data could not be loaded.'); }
    if (res.status === 404) return fail('not-found', 'This company has no valuation in the demo data.');
    if (!res.ok) return fail(kindFromStatus(res.status), `The demo data answered ${res.status}.`);
    try {
      const json: unknown = await res.json();
      // A catch-all rewrite can answer 200 with HTML; only a real summary counts.
      if (typeof json !== 'object' || json === null || !('valuation' in json)) return fail('not-found', 'This company has no valuation in the demo data.');
      return ok(json as ValuationSummaryDto);
    } catch {
      return fail('not-found', 'This company has no valuation in the demo data.');
    }
  }

  return {
    funds: base.funds,
    companies: base.companies,
    valuations: { summary, updateApproach: refuse, updateScenario: refuse },
  };
}
