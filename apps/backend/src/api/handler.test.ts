import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openFile, openMemory, type Db } from '../db.js';
import { seed } from '../seed.js';
import { handle, type ApiRequest } from './handler.js';

let db: Db;
beforeEach(() => { db = openMemory(); seed(db); });

const call = (method: string, path: string, body?: unknown, principal?: string, d: Db = db) =>
  handle(d, { method, path, headers: { 'x-principal': principal }, body } satisfies ApiRequest);
const val = (v: { kind: string; value?: number }) => (v.kind === 'value' ? v.value : v.kind);
const summary = (principal?: string) => call('GET', '/api/companies/cohesity/valuation-summary', undefined, principal);

describe('health', () => {
  it('identifies the service so a catch-all page is not mistaken for it', () => {
    const r = call('GET', '/api/health');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ service: 'scalar-backend', version: 1 });
  });
});

describe('Cohesity valuation summary (hand-worked in docs/backend/seam-inventory.md)', () => {
  it('computes the chain from the stored inputs', () => {
    const r = summary();
    expect(r.status).toBe(200);
    const b = r.body as any;
    expect(val(b.approaches[0].equity)).toBe(156_000_000);
    expect(val(b.approaches[1].equity)).toBe(148_750_000);
    expect(val(b.weightedEquity)).toBe(153_100_000);
    expect(val(b.weightedEnterpriseValue)).toBe(165_100_000);
    expect(b.issues).toEqual([]);
    expect(b.approaches[0].weights).toEqual([{ scenarioId: 'cohesity-scn-1', weight: 0.6 }]);
  });
  it('matches the company record equity value', () => {
    const rec = JSON.parse((db.prepare('SELECT record FROM companies WHERE id = ?').get('cohesity') as { record: string }).record);
    expect(val((summary().body as any).weightedEquity)).toBe(rec.equityValue);
  });
  it('a company with no valuation yet is not found, never an empty summary', () => {
    const r = call('GET', '/api/companies/abc-co/valuation-summary');
    expect(r.status).toBe(404);
    expect((r.body as any).problem.kind).toBe('not-found');
  });
  it('an unknown company is not found', () => {
    expect(call('GET', '/api/companies/nope/valuation-summary').status).toBe(404);
  });
  it('a principal with no grants cannot see the company (reads as not found)', () => {
    expect(summary('none').status).toBe(404);
  });
});

describe('editing', () => {
  const patchWeight = (weight: unknown, principal?: string) =>
    call('PATCH', '/api/valuations/cohesity-val-1/approaches/cohesity-gpc', { weight }, principal);

  it('recomputes from the new input: off-total weights are reported and not calculated, never rescaled', () => {
    const r = patchWeight(0.5);
    expect(r.status).toBe(200);
    const b = r.body as any;
    expect(b.issues[0]).toMatchObject({ code: 'approach-weights' });
    expect(b.issues[0].message).toBe('Approach weights total 90.0%, not 100%.');
    expect(b.weightedEquity).toMatchObject({ absence: 'not-calculated' });
    expect(b.approaches[0].weights[0].weight).toBe(0.5);
  });
  it('is never stale: a later read reflects the edit, and fixing the weights restores the figure', () => {
    patchWeight(0.5);
    expect((summary().body as any).weightedEquity).toMatchObject({ absence: 'not-calculated' });
    call('PATCH', '/api/valuations/cohesity-val-1/approaches/cohesity-ma', { weight: 0.5 });
    expect(val((summary().body as any).weightedEquity)).toBe(0.5 * 156_000_000 + 0.5 * 148_750_000);
  });
  it('rejects an invalid weight with field messages', () => {
    for (const bad of [1.5, -0.1, 'half', Number.NaN]) {
      const r = patchWeight(bad);
      expect(r.status).toBe(422);
      expect((r.body as any).problem.fields.weight).toBeDefined();
    }
    expect(val((summary().body as any).weightedEquity)).toBe(153_100_000);
  });
  it('a calibrated approach drops out and its weight stops counting', () => {
    call('PATCH', '/api/valuations/cohesity-val-1/approaches/cohesity-ma', { calibrated: true });
    const r = call('PATCH', '/api/valuations/cohesity-val-1/approaches/cohesity-gpc', { weight: 1 });
    expect((r.body as any).issues).toEqual([]);
    expect(val((r.body as any).weightedEquity)).toBe(156_000_000);
  });
  it('a single scenario below 100% is reported and the figure is not calculated', () => {
    const r = call('PATCH', '/api/valuations/cohesity-val-1/scenarios/cohesity-scn-1', { probability: 0.8 });
    expect((r.body as any).issues[0]).toMatchObject({ code: 'scenario-probabilities', total: 0.8 });
    expect((r.body as any).weightedEquity).toMatchObject({ absence: 'not-calculated' });
  });
  it('an auditor can read but not edit', () => {
    expect(summary('auditor').status).toBe(200);
    const r = patchWeight(0.5, 'auditor');
    expect(r.status).toBe(403);
    expect((r.body as any).problem.kind).toBe('forbidden');
    expect(val((summary().body as any).weightedEquity)).toBe(153_100_000);
  });
  it('an unknown approach or scenario is not found', () => {
    expect(call('PATCH', '/api/valuations/cohesity-val-1/approaches/nope', { weight: 0.1 }).status).toBe(404);
    expect(call('PATCH', '/api/valuations/cohesity-val-1/scenarios/nope', { probability: 1 }).status).toBe(404);
    expect(call('PATCH', '/api/valuations/nope/approaches/x', { weight: 0.1 }).status).toBe(404);
  });
  it('unknown routes are not found', () => {
    expect(call('GET', '/api/nope').status).toBe(404);
  });
});

describe('persistence', () => {
  let dir: string;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'scalar-')); });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('an edit survives closing and reopening the database file (a server restart)', () => {
    const file = join(dir, 'x.db');
    const a = openFile(file);
    seed(a);
    call('PATCH', '/api/valuations/cohesity-val-1/approaches/cohesity-gpc', { weight: 0.7 }, undefined, a);
    call('PATCH', '/api/valuations/cohesity-val-1/approaches/cohesity-ma', { weight: 0.3 }, undefined, a);
    a.close();
    const b = openFile(file);
    const r = call('GET', '/api/companies/cohesity/valuation-summary', undefined, undefined, b).body as any;
    expect(r.approaches.map((x: any) => x.weights[0].weight)).toEqual([0.7, 0.3]);
    expect(val(r.weightedEquity)).toBeCloseTo(0.7 * 156_000_000 + 0.3 * 148_750_000, 2);
    b.close();
  });
});

describe('seed', () => {
  it('loads the 200 companies and 5 funds', () => {
    expect((db.prepare('SELECT COUNT(*) AS n FROM companies').get() as { n: number }).n).toBe(200);
    expect((db.prepare('SELECT COUNT(*) AS n FROM funds').get() as { n: number }).n).toBe(5);
  });
  it('is deterministic: two seeds give identical valuation rows', () => {
    const other = openMemory();
    seed(other);
    const dump = (d: Db) => JSON.stringify(d.prepare('SELECT * FROM approaches ORDER BY id').all());
    expect(dump(other)).toBe(dump(db));
  });
});
