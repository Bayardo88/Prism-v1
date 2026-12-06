/**
 * The scenario sheet for a company: the backend engine's figures when it has them, otherwise the screen's own
 * (local) figures. The layout (currency columns, the FX band, the pickers) always comes from `scenarioFor`.
 */
import type { Company } from '../../data/fixtures.js';
import { useBackendQuery } from '../../data/useBackendQuery.js';
import { scenarioFromBackend } from './backendScenario.js';
import { scenarioFor } from './shared.js';

export function useScenario(company: Company | undefined) {
  const local = scenarioFor(company);
  const q = useBackendQuery(company ? (repo) => repo.company.waterfall(company.id) : undefined, [company?.id]);
  const fromBackend = q.data !== undefined;
  return { ...local, columns: q.data ? scenarioFromBackend(local.columns, q.data) : local.columns, fromBackend, error: q.error };
}
