import { describe, expect, it } from 'vitest';
import { firmMember, type Principal } from '../../../core/build/index.js';
import { createMemoryRepository } from './repository.js';

const FIRM = 'spatical';

describe('memory repository', () => {
  it('lists every company for a firm-wide member, with no paging', async () => {
    const repo = createMemoryRepository({ firmId: FIRM, principal: firmMember('u', 'analyst', FIRM) });
    const r = await repo.companies.list();
    expect(r.ok && r.data.length).toBe(200);
  });

  it('filters by fund, query and status', async () => {
    const repo = createMemoryRepository({ firmId: FIRM, principal: firmMember('u', 'analyst', FIRM) });
    const vip = await repo.companies.list({ fundId: 'vip' });
    expect(vip.ok && vip.data.every((c) => c.fundId === 'vip') && vip.data.length > 0).toBe(true);
    const abc = await repo.companies.list({ query: 'abc co' });
    expect(abc.ok && abc.data[0]?.id).toBe('abc-co');
    const none = await repo.companies.list({ query: 'zzzz-no-such' });
    expect(none.ok && none.data).toEqual([]);
  });

  it('scopes a fund-level principal to that fund and hides the rest', async () => {
    const p: Principal = { userId: 'u', role: 'analyst', grants: [{ scope: { type: 'fund', id: 'vip' }, level: 'view' }] };
    const repo = createMemoryRepository({ firmId: FIRM, principal: p });
    const list = await repo.companies.list();
    expect(list.ok && list.data.every((c) => c.fundId === 'vip')).toBe(true);
    const outside = await repo.companies.get('perplexity'); // fund-i
    expect(!outside.ok && outside.problem.kind).toBe('not-found');
    const inside = await repo.companies.get('abc-co'); // vip
    expect(inside.ok).toBe(true);
  });

  it('a principal with no access is forbidden, never an empty list', async () => {
    const nobody: Principal = { userId: 'u', role: 'analyst', grants: [] };
    const repo = createMemoryRepository({ firmId: FIRM, principal: nobody });
    const list = await repo.companies.list();
    expect(!list.ok && list.problem.kind).toBe('forbidden');
    const funds = await repo.funds.list();
    expect(!funds.ok && funds.problem.kind).toBe('forbidden');
  });

  it('reports an unknown company as not found', async () => {
    const repo = createMemoryRepository({ firmId: FIRM, principal: firmMember('u', 'analyst', FIRM) });
    const r = await repo.companies.get('nope');
    expect(!r.ok && r.problem.kind).toBe('not-found');
  });

  it('lists funds', async () => {
    const repo = createMemoryRepository({ firmId: FIRM, principal: firmMember('u', 'auditor', FIRM) });
    const r = await repo.funds.list();
    expect(r.ok && r.data.map((f) => f.id)).toContain('vip');
  });
});
