/**
 * Which repository the app uses, chosen ONCE at startup, and the connection state.
 *
 *   api     the local backend (`npm run dev:full`). Probes `/api/health` (1.5 s, body validated).
 *   static  a backend-generated snapshot, read only (the Netlify demo).
 *
 * The mode comes from `product-config.json` next to `index.html`; with no file it is `api`
 * on localhost and `static` anywhere else. A lost connection never falls back to memory
 * silently: the last data stays on screen, the app says so, and the user chooses Retry or
 * "Switch to demo data". Writes never succeed anywhere but the backend.
 *
 * `?principal=auditor` (before the `#`) is a LOCAL ROLE SWITCH for demos, not sign-in.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { EDITING_ROLES, firmMember } from '../domain/index.js';
import { firm } from './fixtures.js';
import { createMemoryRepository, type ProductRepository } from './repository.js';
import { createHttpRepository, probeBackend } from './httpRepository.js';
import { createStaticRepository } from './staticRepository.js';

export type BackendMode = 'api' | 'static';
export type BackendStatus = 'connecting' | 'online' | 'lost';

export interface BackendState {
  mode: BackendMode;
  status: BackendStatus;
  repo: ProductRepository;
  /** True when no write can succeed (static demo). */
  readOnly: boolean;
  principal: string;
  retry: () => void;
  switchToDemo: () => void;
}

const memory = createMemoryRepository({ firmId: firm.id, principal: firmMember('demo', 'analyst', firm.id) });
const Ctx = createContext<BackendState>({
  mode: 'static', status: 'online', repo: memory, readOnly: true, principal: 'analyst', retry: () => {}, switchToDemo: () => {},
});

export const useBackend = () => useContext(Ctx);

const isLocal = () => ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

async function readMode(): Promise<BackendMode> {
  try {
    const res = await fetch('./product-config.json', { cache: 'no-store' });
    if (res.ok) {
      const cfg: unknown = await res.json();
      const mode = (cfg as { mode?: unknown } | null)?.mode;
      if (mode === 'api' || mode === 'static') return mode;
    }
  } catch { /* fall through to the default */ }
  return isLocal() ? 'api' : 'static';
}

export function BackendProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<BackendMode | null>(null);
  const [status, setStatus] = useState<BackendStatus>('connecting');
  const principal = useMemo(() => new URLSearchParams(window.location.search).get('principal') ?? 'analyst', []);

  useEffect(() => { void readMode().then(setMode); }, []);

  const probe = useCallback(async () => {
    setStatus('connecting');
    setStatus((await probeBackend()) ? 'online' : 'lost');
  }, []);

  useEffect(() => {
    if (mode === 'api') void probe();
    if (mode === 'static') setStatus('online');
  }, [mode, probe]);

  const repo = useMemo<ProductRepository>(() => {
    if (mode === 'static') return createStaticRepository({ base: memory });
    return createHttpRepository({
      base: memory, principal,
      onUnavailable: () => setStatus('lost'),
      onAvailable: () => setStatus('online'),
    });
  }, [mode, principal]);

  const value = useMemo<BackendState>(() => ({
    mode: mode ?? 'api', status, repo, principal,
    // No write can succeed in the static demo, nor for a role that may only view.
    readOnly: mode === 'static' || !(EDITING_ROLES as readonly string[]).includes(principal),
    retry: () => { void probe(); },
    switchToDemo: () => setMode('static'),
  }), [mode, status, repo, principal, probe]);

  // Hold the first render until the mode is known, so no screen loads from the wrong repository.
  if (mode === null) return null;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
