/**
 * Load something through the repository and get the screen's state back.
 *
 *   const r = useResource(() => repo.companies.list(), []);
 *   if (r.state === 'loading') return <Skeleton … />;
 *   if (r.state === 'forbidden') return <EmptyState … no access … />;
 *   if (r.state === 'serverError') return <Banner tone="negative" … retry={r.reload} />;
 *   if (r.state === 'empty') return <EmptyState … action that fills it … />;
 *   return <Content rows={r.data} />;
 *
 * `state` is always one of the §5 vocabulary (`AsyncState`). A stale response
 * from a previous request never overwrites a newer one.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { stateOf, type Problem, type Result } from '../../../core/build/index.js';
import type { AsyncState } from '../../../core/build/index.js';

export interface Resource<T> {
  state: AsyncState;
  data: T | undefined;
  problem: Problem | undefined;
  reload: () => void;
}

export interface ResourceOptions<T> {
  /** When true the loaded data counts as `empty`. Default: an empty array. */
  isEmpty?: (data: T) => boolean;
}

const emptyArray = (d: unknown) => Array.isArray(d) && d.length === 0;

export function useResource<T>(load: () => Promise<Result<T>>, deps: readonly unknown[], opts: ResourceOptions<T> = {}): Resource<T> {
  const [snap, setSnap] = useState<{ state: AsyncState; data?: T; problem?: Problem }>({ state: 'loading' });
  const [tick, setTick] = useState(0);
  const latest = useRef(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const isEmpty = opts.isEmpty ?? emptyArray;
  const isEmptyRef = useRef(isEmpty);
  isEmptyRef.current = isEmpty;

  useEffect(() => {
    const id = ++latest.current;
    setSnap((s) => ({ ...s, state: 'loading' }));
    loadRef.current().then(
      (r) => {
        if (id !== latest.current) return;
        if (r.ok) setSnap({ state: isEmptyRef.current(r.data) ? 'empty' : 'ready', data: r.data });
        else setSnap({ state: stateOf(r.problem), problem: r.problem });
      },
      () => {
        if (id !== latest.current) return;
        setSnap({ state: 'serverError', problem: { kind: 'server', message: 'Something went wrong.', retryable: true } });
      },
    );
    return () => { latest.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { state: snap.state, data: snap.data, problem: snap.problem, reload };
}
