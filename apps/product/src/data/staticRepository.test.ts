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
  it('serves each company and firm read from its own file', async () => {
    const asked: string[] = [];
    const repo = createStaticRepository({ base, fetchImpl: (async (u: string) => { asked.push(u); return res(200, '{"periods":[],"securities":[],"payouts":[]}'); }) as unknown as typeof fetch });
    await repo.company.financials('a'); await repo.company.capTable('a'); await repo.company.waterfall('a');
    await repo.company.documents('a'); await repo.company.auditLog('a'); await repo.company.dailyNav('a');
    await repo.firm.auditLog(); await repo.firm.users(); await repo.firm.compGroups();
    expect(asked).toEqual([
      './snapshot/companies/a/financials.json', './snapshot/companies/a/cap-table.json', './snapshot/companies/a/waterfall.json',
      './snapshot/companies/a/documents.json', './snapshot/companies/a/audit-log.json', './snapshot/companies/a/daily-nav.json',
      './snapshot/firm/audit-log.json', './snapshot/firm/users.json', './snapshot/firm/comp-groups.json',
    ]);
  });
  it('reads the first version from the plain file and any other from <name>.<key>.json', async () => {
    const asked: string[] = [];
    const repo = createStaticRepository({ base, fetchImpl: (async (u: string) => { asked.push(u); return res(200, '{"periods":[],"securities":[],"payouts":[],"capTables":[]}'); }) as unknown as typeof fetch });
    await repo.company.capTable('a'); await repo.company.capTable('a', { capTable: 'ct-primary' }); await repo.company.capTable('a', { capTable: 'ct-secondary' });
    await repo.company.financials('a', { financial: 'fin-downside' }); await repo.company.financials('a', { financial: 'fin-primary' });
    await repo.company.waterfall('a', undefined, { capTable: 'ct-secondary' }); await repo.versions.list('a');
    expect(asked).toEqual([
      './snapshot/companies/a/cap-table.json', './snapshot/companies/a/cap-table.json', './snapshot/companies/a/cap-table.ct-secondary.json',
      './snapshot/companies/a/financials.fin-downside.json', './snapshot/companies/a/financials.json',
      './snapshot/companies/a/waterfall.ct-secondary.json', './snapshot/companies/a/versions.json',
    ]);
  });
  it('refuses saving and cloning, so a demo never appears to save', async () => {
    const repo = createStaticRepository({ base, fetchImpl: (async () => res(200, '{}')) as typeof fetch });
    for (const r of [
      await repo.capTables.saveSecurities('a', 'ct-primary', { revision: 1, securities: [] }),
      await repo.capTables.saveOwnership('a', 'ct-primary', { revision: 1, positions: [] }),
      await repo.versions.clone('a', { kind: 'capTable', fromKey: 'ct-primary', name: 'n' }),
    ]) expect(r).toMatchObject({ ok: false, problem: { kind: 'forbidden', message: READ_ONLY_MESSAGE } });
  });
  it('a custom equity value needs the engine, so the demo refuses it', async () => {
    const repo = createStaticRepository({ base, fetchImpl: (async () => res(200, '{"payouts":[]}')) as typeof fetch });
    expect(await repo.company.waterfall('a', 5_000_000)).toMatchObject({ ok: false, problem: { kind: 'forbidden', message: READ_ONLY_MESSAGE } });
  });
  it('HTML from a catch-all rewrite is not data, for any read', async () => {
    const repo = createStaticRepository({ base, fetchImpl: (async () => res(200, '<html></html>')) as typeof fetch });
    expect(await repo.company.financials('a')).toMatchObject({ ok: false, problem: { kind: 'not-found' } });
    expect(await repo.firm.users()).toMatchObject({ ok: false, problem: { kind: 'not-found' } });
  });
  it('refuses every write, so a demo never appears to save', async () => {
    const repo = createStaticRepository({ base, fetchImpl: (async () => res(200, '{}')) as typeof fetch });
    for (const r of [await repo.valuations.updateApproach('v', 'a', { weight: 0.5 }), await repo.valuations.updateScenario('v', 's', { probability: 1 })]) {
      expect(r).toMatchObject({ ok: false, problem: { kind: 'forbidden', message: READ_ONLY_MESSAGE } });
    }
  });
});
