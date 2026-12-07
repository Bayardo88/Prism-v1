import { describe, expect, it } from 'vitest';
import { firmMember } from '../../../core/build/index.js';
import { createMemoryRepository } from './repository.js';
import { createStaticRepository, READ_ONLY_MESSAGE } from './staticRepository.js';

const base = createMemoryRepository({ firmId: 'spatical', principal: firmMember('t', 'analyst', 'spatical') });
const res = (status: number, body: string) => new Response(body, { status });

describe('static (snapshot) repository', () => {
  it('serves the snapshot', async () => {
    const repo = createStaticRepository({ base, fetchImpl: (async () => res(200, '{"valuation":{"id":"v"}}')) as typeof fetch });
    expect(await repo.valuations.summary('cohesity')).toEqual({ ok: true, data: { valuation: { id: 'v' } } });
  });
  it('a company with no snapshot file is not found', async () => {
    const repo = createStaticRepository({ base, fetchImpl: (async () => res(404, 'nope')) as typeof fetch });
    expect(await repo.valuations.summary('abc-co')).toMatchObject({ ok: false, problem: { kind: 'not-found' } });
  });
  it('HTML from a catch-all rewrite is not a snapshot', async () => {
    const repo = createStaticRepository({ base, fetchImpl: (async () => res(200, '<html></html>')) as typeof fetch });
    expect(await repo.valuations.summary('abc-co')).toMatchObject({ ok: false, problem: { kind: 'not-found' } });
  });
  it('refuses every write, so a demo never appears to save', async () => {
    const repo = createStaticRepository({ base, fetchImpl: (async () => res(200, '{}')) as typeof fetch });
    for (const r of [await repo.valuations.updateApproach('v', 'a', { weight: 0.5 }), await repo.valuations.updateScenario('v', 's', { probability: 1 })]) {
      expect(r).toMatchObject({ ok: false, problem: { kind: 'forbidden', message: READ_ONLY_MESSAGE } });
    }
  });
});
