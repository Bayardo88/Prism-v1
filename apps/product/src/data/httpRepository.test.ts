import { describe, expect, it, vi } from 'vitest';
import { firmMember } from '../../../core/build/index.js';
import { createHttpRepository, probeBackend } from './httpRepository.js';
import { createMemoryRepository } from './repository.js';

const base = createMemoryRepository({ firmId: 'spatical', principal: firmMember('t', 'analyst', 'spatical') });
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('probeBackend', () => {
  it('accepts only the real health body', async () => {
    expect(await probeBackend('', async () => json(200, { service: 'scalar-backend', version: 1, engineVersion: '1' }))).toMatchObject({ service: 'scalar-backend' });
    // A catch-all rewrite answers 200 with HTML, which must not count as the API.
    expect(await probeBackend('', async () => new Response('<html></html>', { status: 200 }))).toBeNull();
    expect(await probeBackend('', async () => json(200, { ok: true }))).toBeNull();
    expect(await probeBackend('', async () => json(502, { problem: {} }))).toBeNull();
  });
  it('gives up when the network fails or hangs', async () => {
    expect(await probeBackend('', async () => { throw new TypeError('network'); })).toBeNull();
    const hang = ((_: unknown, init?: RequestInit) => new Promise((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new Error('aborted'))))) as typeof fetch;
    expect(await probeBackend('', hang, 20)).toBeNull();
  });
});

describe('http repository', () => {
  const make = (fetchImpl: typeof fetch, extra = {}) => {
    const onUnavailable = vi.fn();
    const onAvailable = vi.fn();
    return { onUnavailable, onAvailable, repo: createHttpRepository({ base, fetchImpl, onUnavailable, onAvailable, principal: 'auditor', ...extra }) };
  };

  it('returns the data and sends the principal header', async () => {
    const f = vi.fn(async () => json(200, { valuation: { id: 'v' } }));
    const { repo, onAvailable } = make(f as unknown as typeof fetch);
    const r = await repo.valuations.summary('cohesity');
    expect(r).toEqual({ ok: true, data: { valuation: { id: 'v' } } });
    expect(f).toHaveBeenCalledWith('/api/companies/cohesity/valuation-summary', expect.objectContaining({ headers: { 'x-principal': 'auditor' } }));
    expect(onAvailable).toHaveBeenCalled();
  });
  it('a network failure is unavailable and reported', async () => {
    const { repo, onUnavailable } = make((async () => { throw new TypeError('network'); }) as typeof fetch);
    const r = await repo.valuations.summary('cohesity');
    expect(r).toMatchObject({ ok: false, problem: { kind: 'unavailable', retryable: true } });
    expect(onUnavailable).toHaveBeenCalledOnce();
  });
  it('a 502 from the dev proxy is unreachable, not an answer', async () => {
    const { repo, onUnavailable, onAvailable } = make((async () => json(502, { problem: { kind: 'unavailable', message: 'x', retryable: true } })) as typeof fetch);
    expect(await repo.valuations.summary('cohesity')).toMatchObject({ ok: false, problem: { kind: 'unavailable' } });
    expect(onUnavailable).toHaveBeenCalledOnce();
    expect(onAvailable).not.toHaveBeenCalled();
  });
  it('an HTML page is unavailable', async () => {
    const { repo, onUnavailable } = make((async () => new Response('<html></html>', { status: 200 })) as typeof fetch);
    expect(await repo.valuations.summary('cohesity')).toMatchObject({ ok: false, problem: { kind: 'unavailable' } });
    expect(onUnavailable).toHaveBeenCalled();
  });
  it('passes a backend problem through, with its field messages', async () => {
    const problem = { kind: 'validation', message: 'The change is not valid.', fields: { weight: ['Weight must be a number from 0 to 1.'] }, retryable: false };
    const { repo, onAvailable } = make((async () => json(422, { problem })) as typeof fetch);
    expect(await repo.valuations.updateApproach('v', 'a', { weight: 9 })).toEqual({ ok: false, problem });
    expect(onAvailable).toHaveBeenCalled();
  });
  it('maps a bare error status to a problem kind', async () => {
    const { repo } = make((async () => json(404, {})) as typeof fetch);
    expect(await repo.valuations.summary('x')).toMatchObject({ ok: false, problem: { kind: 'not-found' } });
  });
  it('sends writes as JSON PATCH', async () => {
    const f = vi.fn(async () => json(200, { valuation: { id: 'v' } }));
    const { repo } = make(f as unknown as typeof fetch);
    await repo.valuations.updateScenario('v 1', 's', { probability: 0.5 });
    expect(f).toHaveBeenCalledWith('/api/valuations/v%201/scenarios/s', expect.objectContaining({ method: 'PATCH', body: '{"probability":0.5}' }));
  });
});
