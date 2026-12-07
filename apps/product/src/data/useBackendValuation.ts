/**
 * A company's valuation summary from the backend, with writes. It returns what a screen
 * needs and nothing about transport.
 *
 *   - `dto` is the last data loaded or saved; it stays on screen if the connection drops.
 *   - `notFound` means the backend has no valuation for this company: use the screen's own data.
 *   - `save*` sends the edit and replaces `dto` with the recomputed response. A refused or
 *     failed write leaves `dto` untouched and sets `error`: nothing appears to save.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApproachPatch, Problem, Result, ScenarioPatch, ValuationSummaryDto } from '../../../core/build/index.js';
import { useBackend } from './backend.js';

export interface BackendValuation {
  dto: ValuationSummaryDto | undefined;
  loading: boolean;
  notFound: boolean;
  /** The last failed load or write. */
  error: Problem | undefined;
  saving: boolean;
  readOnly: boolean;
  saveApproach: (approachId: string, patch: ApproachPatch) => Promise<boolean>;
  saveScenario: (scenarioId: string, patch: ScenarioPatch) => Promise<boolean>;
  reload: () => void;
}

export function useBackendValuation(companyId: string): BackendValuation {
  const { repo, readOnly, status } = useBackend();
  const online = status === 'online';
  const [dto, setDto] = useState<ValuationSummaryDto>();
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<Problem>();
  const [saving, setSaving] = useState(false);
  const [tick, setTick] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    const id = ++latest.current;
    setLoading(true);
    void repo.valuations.summary(companyId).then((r) => {
      if (id !== latest.current) return;
      setLoading(false);
      if (r.ok) { setDto(r.data); setNotFound(false); setError(undefined); return; }
      setError(r.problem);
      // Only a definite "no valuation" switches the screen to its own data. A lost connection keeps the last data.
      if (r.problem.kind === 'not-found') { setNotFound(true); setDto(undefined); }
    });
    return () => { latest.current += 1; };
  }, [repo, companyId, tick, online]);

  const write = useCallback(async (send: () => Promise<Result<ValuationSummaryDto>>) => {
    setSaving(true);
    const r = await send();
    setSaving(false);
    if (r.ok) { setDto(r.data); setError(undefined); return true; }
    setError(r.problem);
    return false;
  }, []);

  const valuationId = dto?.valuation.id;
  return {
    dto, loading, notFound, error, saving, readOnly,
    saveApproach: (a, patch) => (valuationId ? write(() => repo.valuations.updateApproach(valuationId, a, patch)) : Promise.resolve(false)),
    saveScenario: (s, patch) => (valuationId ? write(() => repo.valuations.updateScenario(valuationId, s, patch)) : Promise.resolve(false)),
    reload: () => setTick((t) => t + 1),
  };
}
