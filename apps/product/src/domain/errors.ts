/**
 * One shape for "something went wrong", and its mapping onto the state
 * vocabulary (domain-logic.md §5). A real service reports failures in a few
 * recurring ways (a field-level validation error, no access, not found, a
 * conflicting change, an upstream outage, a server fault); the prototype's
 * repository speaks the same shapes so a screen written now keeps working when
 * the storage moves behind a real API.
 *
 * Evidence: INFER (an engineering reading, not a product requirement).
 */
import type { AsyncState } from './state.js';

export type ProblemKind =
  | 'validation'   // the input is wrong; fields say which
  | 'forbidden'    // the user may not see or do this. Never render as an empty list
  | 'not-found'    // the record does not exist (or is hidden from this user)
  | 'conflict'     // the change contradicts the current state (e.g. leaving a locked status)
  | 'unavailable'  // an upstream/third-party service failed; retrying may help
  | 'server';      // anything else

export interface Problem {
  kind: ProblemKind;
  message: string;
  /** Per-field messages, for `validation`. Shown with InCellControl state="error". */
  fields?: Readonly<Record<string, readonly string[]>>;
  /** Whether offering "Retry" makes sense. */
  retryable: boolean;
}

export type Result<T> = { ok: true; data: T } | { ok: false; problem: Problem };

export const ok = <T,>(data: T): Result<T> => ({ ok: true, data });

export const fail = (kind: ProblemKind, message: string, fields?: Problem['fields']): Result<never> => ({
  ok: false,
  problem: { kind, message, fields, retryable: kind === 'unavailable' || kind === 'server' },
});

/** HTTP status → problem kind. Only used when the prototype is pointed at a real API. */
export function kindFromStatus(status: number): ProblemKind {
  if (status === 400 || status === 422) return 'validation';
  if (status === 401 || status === 403) return 'forbidden';
  if (status === 404) return 'not-found';
  if (status === 409) return 'conflict';
  if (status === 502 || status === 503 || status === 504) return 'unavailable';
  return 'server';
}

/**
 * The screen state a problem puts the surface in.
 * - validation → validationError (Banner + field errors)
 * - forbidden  → forbidden (an EmptyState, never an empty list)
 * - not-found  → empty (INFER: a hidden record reads as absent, not as a fault)
 * - the rest   → serverError (SaveState error or a negative Banner with retry)
 */
export function stateOf(problem: Problem): AsyncState {
  switch (problem.kind) {
    case 'validation': return 'validationError';
    case 'forbidden': return 'forbidden';
    case 'not-found': return 'empty';
    default: return 'serverError';
  }
}

/** Banner issues for a validation problem: the message, then one line per field message. */
export function issuesOf(problem: Problem): string[] {
  const lines = Object.entries(problem.fields ?? {}).flatMap(([field, msgs]) => msgs.map((m) => `${field}: ${m}`));
  return lines.length ? lines : [problem.message];
}
