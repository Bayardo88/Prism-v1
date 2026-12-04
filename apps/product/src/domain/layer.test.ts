import { describe, expect, it } from 'vitest';
import { accessLevelFor, can, firmMember, isReadOnly, visibleTo, type Principal } from './access.js';
import { displayValue } from './display.js';
import { issuesOf, kindFromStatus, fail, ok, stateOf } from './errors.js';
import { JOB_WATCHDOG_MS, jobState, reconcile, shouldPoll, withWatchdog, type Job } from './jobs.js';
import { seedCompany } from './model.js';
import { primaryValuation, summaryValue } from './reporting.js';

const FIRM = 'f1';
const target = { firmId: FIRM, fundId: 'fund-a', companyId: 'co-1' };

describe('access', () => {
  it('a firm grant covers every fund and company in the firm', () => {
    const p = firmMember('u', 'analyst', FIRM);
    expect(accessLevelFor(p, target)).toBe('edit');
    expect(accessLevelFor(p, { firmId: 'other' })).toBeUndefined();
  });

  it('a fund grant covers that fund only; a company grant that company only', () => {
    const p: Principal = {
      userId: 'u', role: 'analyst',
      grants: [{ scope: { type: 'fund', id: 'fund-a' }, level: 'edit' }, { scope: { type: 'company', id: 'co-9' }, level: 'view' }],
    };
    expect(accessLevelFor(p, target)).toBe('edit');
    expect(accessLevelFor(p, { firmId: FIRM, fundId: 'fund-b', companyId: 'co-2' })).toBeUndefined();
    expect(accessLevelFor(p, { firmId: FIRM, fundId: 'fund-b', companyId: 'co-9' })).toBe('view');
  });

  it('the highest covering level wins', () => {
    const p: Principal = {
      userId: 'u', role: 'analyst',
      grants: [{ scope: { type: 'firm', id: FIRM }, level: 'view' }, { scope: { type: 'company', id: 'co-1' }, level: 'edit' }],
    };
    expect(accessLevelFor(p, target)).toBe('edit');
    expect(accessLevelFor(p, { firmId: FIRM, companyId: 'co-2' })).toBe('view');
  });

  it('no grant means no access, whatever the role', () => {
    const p: Principal = { userId: 'u', role: 'firm-admin', grants: [] };
    expect(can(p, 'view', target)).toBe(false);
    expect(can(p, 'edit', target)).toBe(false);
  });

  it('a role narrows a grant but never widens it', () => {
    // An Auditor with an edit grant still cannot edit.
    const auditor: Principal = { userId: 'u', role: 'auditor', grants: [{ scope: { type: 'firm', id: FIRM }, level: 'edit' }] };
    expect(can(auditor, 'edit', target)).toBe(false);
    expect(can(auditor, 'view', target)).toBe(true);
    // An Analyst with only a view grant cannot edit.
    const viewOnly: Principal = { userId: 'u', role: 'analyst', grants: [{ scope: { type: 'firm', id: FIRM }, level: 'view' }] };
    expect(can(viewOnly, 'edit', target)).toBe(false);
  });

  it('gates export and documents by role', () => {
    expect(can(firmMember('u', 'limited-viewer', FIRM), 'export', target)).toBe(false);
    expect(can(firmMember('u', 'limited-viewer', FIRM), 'documents', target)).toBe(false);
    expect(can(firmMember('u', 'document-viewer', FIRM), 'export', target)).toBe(false);
    expect(can(firmMember('u', 'document-viewer', FIRM), 'documents', target)).toBe(true);
    expect(can(firmMember('u', 'export-viewer', FIRM), 'export', target)).toBe(true);
  });

  it('only a firm admin with an admin grant manages users; the audit log is for editing roles', () => {
    expect(can(firmMember('u', 'firm-admin', FIRM), 'manage-users', target)).toBe(true);
    expect(can(firmMember('u', 'analyst', FIRM), 'manage-users', target)).toBe(false);
    expect(can(firmMember('u', 'analyst', FIRM), 'audit-log', target)).toBe(true);
    expect(can(firmMember('u', 'auditor', FIRM), 'audit-log', target)).toBe(false);
  });

  it('read-only when viewing as an auditor, as an Auditor role, or without edit rights (P8)', () => {
    const analyst = firmMember('u', 'analyst', FIRM);
    expect(isReadOnly(analyst, target)).toBe(false);
    expect(isReadOnly(analyst, target, 'auditor')).toBe(true);
    expect(isReadOnly(firmMember('u', 'auditor', FIRM), target)).toBe(true);
    expect(isReadOnly(firmMember('u', 'limited-viewer', FIRM), target)).toBe(true);
  });

  it('visibleTo keeps only what the principal may view', () => {
    const p: Principal = { userId: 'u', role: 'analyst', grants: [{ scope: { type: 'fund', id: 'fund-a' }, level: 'view' }] };
    const items = [{ id: 1, fundId: 'fund-a' }, { id: 2, fundId: 'fund-b' }];
    expect(visibleTo(p, items, (i) => ({ firmId: FIRM, fundId: i.fundId })).map((i) => i.id)).toEqual([1]);
  });
});

describe('jobs', () => {
  it('a terminal job never moves, whatever the worker reports', () => {
    expect(reconcile('completed', 'in-progress')).toBe('completed');
    expect(reconcile('failed', 'completed')).toBe('failed');
    expect(reconcile('pending', 'in-progress')).toBe('in-progress');
    expect(reconcile('pending', 'completed')).toBe('completed');
  });

  it('gives up on an active job past the watchdog and leaves finished ones alone', () => {
    const old: Job = { id: 'j', status: 'in-progress', createdAt: 0 };
    expect(withWatchdog(old, JOB_WATCHDOG_MS + 1).status).toBe('failed');
    expect(withWatchdog(old, JOB_WATCHDOG_MS).status).toBe('in-progress');
    const done: Job = { id: 'j', status: 'completed', createdAt: 0 };
    expect(withWatchdog(done, JOB_WATCHDOG_MS * 10).status).toBe('completed');
    expect(shouldPoll(old, 1000)).toBe(true);
    expect(shouldPoll(old, JOB_WATCHDOG_MS + 1)).toBe(false);
  });

  it('maps a job onto the state vocabulary', () => {
    expect(jobState('pending')).toBe('loading');
    expect(jobState('in-progress')).toBe('loading');
    expect(jobState('completed')).toBe('ready');
    expect(jobState('failed')).toBe('serverError');
  });
});

describe('errors', () => {
  it('maps HTTP statuses to problem kinds and kinds to screen states', () => {
    expect(kindFromStatus(400)).toBe('validation');
    expect(kindFromStatus(403)).toBe('forbidden');
    expect(kindFromStatus(404)).toBe('not-found');
    expect(kindFromStatus(409)).toBe('conflict');
    expect(kindFromStatus(503)).toBe('unavailable');
    expect(kindFromStatus(500)).toBe('server');
    const state = (kind: Parameters<typeof fail>[0]) => {
      const r = fail(kind, 'x');
      return r.ok ? undefined : stateOf(r.problem);
    };
    expect(state('validation')).toBe('validationError');
    expect(state('forbidden')).toBe('forbidden');
    expect(state('not-found')).toBe('empty');
    expect(state('server')).toBe('serverError');
    expect(state('conflict')).toBe('serverError');
  });

  it('only outages and server faults offer retry', () => {
    const retry = (k: Parameters<typeof fail>[0]) => { const r = fail(k, 'x'); return !r.ok && r.problem.retryable; };
    expect(retry('unavailable')).toBe(true);
    expect(retry('server')).toBe(true);
    expect(retry('validation')).toBe(false);
    expect(retry('forbidden')).toBe(false);
  });

  it('turns field messages into banner lines, else the message', () => {
    const r = fail('validation', 'Invalid', { weight: ['Must total 100%'] });
    expect(!r.ok && issuesOf(r.problem)).toEqual(['weight: Must total 100%']);
    const plain = fail('validation', 'Invalid');
    expect(!plain.ok && issuesOf(plain.problem)).toEqual(['Invalid']);
    expect(ok(1)).toEqual({ ok: true, data: 1 });
  });
});

describe('reporting', () => {
  const m = seedCompany({ id: 'c', asOfIso: '2025-12-31', valuationStatus: 'draft' }).measurements;

  it('draft is not published: a draft valuation yields the Draft absence (P8)', () => {
    const s = summaryValue({ status: 'draft' }, 123);
    expect(s).toEqual({ absence: 'draft' });
    expect(displayValue(s.value, String, s.absence)).toBe('Draft');
    expect(summaryValue(undefined, 123).absence).toBe('draft');
    expect(summaryValue({ status: 'in-review' }, 5).absence).toBe('draft');
  });

  it('reported but missing is Not calculated; a real zero stays zero (P5)', () => {
    expect(summaryValue({ status: 'published' }, undefined).absence).toBe('not-calculated');
    expect(summaryValue({ status: 'final' }, Number.NaN).absence).toBe('not-calculated');
    const zero = summaryValue({ status: 'final' }, 0);
    expect(zero).toEqual({ value: 0 });
    expect(displayValue(zero.value, (n) => `v${n}`, zero.absence)).toBe('v0');
  });

  it('a measurement stands behind its final valuation, else a published one', () => {
    const base = m[0]!.valuations[0]!;
    const a = { ...base, id: 'a', status: 'draft' as const };
    const b = { ...base, id: 'b', status: 'published' as const };
    const c = { ...base, id: 'c', status: 'final' as const };
    expect(primaryValuation({ valuations: [a, b, c] })?.id).toBe('c');
    expect(primaryValuation({ valuations: [a, b] })?.id).toBe('b');
    expect(primaryValuation({ valuations: [a] })?.id).toBe('a');
    expect(primaryValuation({ valuations: [] })).toBeUndefined();
  });
});
