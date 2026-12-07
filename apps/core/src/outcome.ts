/**
 * What an editor's Save learns from the server, in the terms the page needs. Pure: no React, no I/O.
 *
 *   ok                the server acknowledged: the page may say "saved"
 *   issues            what to list in the negative Banner (a validation problem's field messages, or its message)
 *   conflict          the document changed since it was read: offer Reload, do not overwrite
 *   retryable         offering Retry makes sense (an outage or a server fault)
 */
import { issuesOf, type Result } from './errors.js';

export type SaveOutcome =
  | { ok: true }
  | { ok: false; issues: string[]; conflict: boolean; retryable: boolean };

export function outcomeFromResult<T>(r: Result<T>): SaveOutcome {
  if (r.ok) return { ok: true };
  const { problem } = r;
  const conflict = problem.kind === 'conflict';
  return {
    ok: false,
    issues: problem.kind === 'validation' ? issuesOf(problem) : [problem.message],
    conflict,
    retryable: problem.retryable && !conflict,
  };
}
