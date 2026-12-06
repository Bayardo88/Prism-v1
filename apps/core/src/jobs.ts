/**
 * Long-running work (an AI document extraction, a report or export, a bulk
 * import): the lifecycle a page shows while it runs. Pure rules, no timers.
 *
 *   pending → in-progress → completed | failed
 *
 * Rules (INFER):
 * - Completed and failed are **terminal**. A late or stale report from the worker
 *   can never reopen a finished job (no flip-flopping, no second "done" toast).
 * - A job can jump straight to a terminal state.
 * - An active job that has run far longer than any real one is treated as failed
 *   (a watchdog), so the page never spins forever.
 * - Jobs are listed in full, never paged (R15).
 */
import type { AsyncState } from './state.js';

export type JobStatus = 'pending' | 'in-progress' | 'completed' | 'failed';

export const ACTIVE_JOB_STATUSES: readonly JobStatus[] = ['pending', 'in-progress'];

export const isActive = (s: JobStatus) => ACTIVE_JOB_STATUSES.includes(s);
export const isTerminal = (s: JobStatus) => !isActive(s);

/** The age at which an active job is given up on. INFER: the exact figure is operational, not product. */
export const JOB_WATCHDOG_MS = 6 * 60 * 60 * 1000;

export interface Job {
  id: string;
  status: JobStatus;
  /** ms since epoch */
  createdAt: number;
  /** Shown on failure. */
  failureReason?: string;
}

/** The status after the worker reports `reported`. A terminal job never moves. */
export const reconcile = (current: JobStatus, reported: JobStatus): JobStatus =>
  isTerminal(current) ? current : reported;

/** Apply the watchdog: an active job older than the limit becomes failed. */
export function withWatchdog(job: Job, now: number): Job {
  if (isActive(job.status) && now - job.createdAt > JOB_WATCHDOG_MS) {
    return { ...job, status: 'failed', failureReason: job.failureReason ?? 'The job took too long and was stopped.' };
  }
  return job;
}

/** The state vocabulary a job puts its surface in. */
export function jobState(status: JobStatus): AsyncState {
  switch (status) {
    case 'pending':
    case 'in-progress': return 'loading';
    case 'completed': return 'ready';
    case 'failed': return 'serverError';
  }
}

export const JOB_LABEL: Readonly<Record<JobStatus, string>> = {
  pending: 'Queued',
  'in-progress': 'Working',
  completed: 'Done',
  failed: 'Failed',
};

/** Whether the page should keep polling this job. */
export const shouldPoll = (job: Job, now: number) => isActive(withWatchdog(job, now).status);
