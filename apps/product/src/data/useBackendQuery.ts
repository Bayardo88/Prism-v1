/**
 * A read through the repository, for a screen that shows backend data.
 *
 *   const q = useBackendQuery((repo) => repo.company.waterfall(company.id), [company.id]);
 *   q.data      the last data loaded; it stays on screen if the connection drops
 *   q.notFound  the backend has nothing for this (use the screen's own data)
 *   q.error     the last failed load
 *
 * Pass `undefined` for `load` while there is nothing to ask (no company chosen yet).
 */
import { useEffect, useRef, useState } from 'react';
import type { Problem, Result } from '../../../core/build/index.js';
import { useBackend } from './backend.js';
import type { ProductRepository } from './repository.js';

export interface BackendQuery<T> {
  data: T | undefined;
  loading: boolean;
  notFound: boolean;
  error: Problem | undefined;
  reload: () => void;
}

export function useBackendQuery<T>(load: ((repo: ProductRepository) => Promise<Result<T>>) | undefined, deps: readonly unknown[]): BackendQuery<T> {
  const { repo, status } = useBackend();
  const online = status === 'online';
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(load !== undefined);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<Problem>();
  const [tick, setTick] = useState(0);
  const latest = useRef(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const has = load !== undefined;

  useEffect(() => {
    const id = ++latest.current;
    const run = loadRef.current;
    if (!run) { setLoading(false); setData(undefined); setNotFound(false); setError(undefined); return undefined; }
    setLoading(true);
    void run(repo).then((r) => {
      if (id !== latest.current) return;
      setLoading(false);
      if (r.ok) { setData(r.data); setNotFound(false); setError(undefined); return; }
      setError(r.problem);
      // Only a definite "nothing here" switches the screen to its own data. A lost connection keeps the last data.
      if (r.problem.kind === 'not-found') { setNotFound(true); setData(undefined); }
    });
    return () => { latest.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, has, tick, online, ...deps]);

  return { data, loading, notFound, error, reload: () => setTick((t) => t + 1) };
}
