// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fail, outcomeFromResult, ok } from '../../../core/build/index.js';
import { useEditor } from './useEditor.js';

afterEach(() => { vi.useRealTimers(); });

const edit = (h: { result: { current: ReturnType<typeof useEditor<string>> } }, to: string) => act(() => { h.result.current.update(() => to); });
const save = async (h: { result: { current: ReturnType<typeof useEditor<string>> } }) => { await act(async () => { h.result.current.save(); }); };

describe('useEditor without onSave (the simulated Save is unchanged)', () => {
  it('goes unsaved → saving → saved after the delay', () => {
    vi.useFakeTimers();
    const h = renderHook(() => useEditor(() => 'a'));
    expect(h.result.current.saveState).toBe('no-changes');
    edit(h, 'b');
    expect(h.result.current.saveState).toBe('unsaved');
    act(() => { h.result.current.save(); });
    expect(h.result.current.saveState).toBe('saving');
    act(() => { vi.advanceTimersByTime(400); });
    expect(h.result.current.saveState).toBe('saved');
    expect(h.result.current.dirty).toBe(false);
  });
});

describe('useEditor with onSave (a real Save)', () => {
  it('says saved only when the server acknowledged, and sends the edited data', async () => {
    let release: (v: ReturnType<typeof outcomeFromResult>) => void = () => {};
    const onSave = vi.fn(() => new Promise<ReturnType<typeof outcomeFromResult>>((r) => { release = r; }));
    const h = renderHook(() => useEditor(() => 'a', { onSave }));
    edit(h, 'b');
    act(() => { h.result.current.save(); });
    expect(onSave).toHaveBeenCalledWith('b');
    expect(h.result.current.saveState).toBe('saving'); // not "saved" yet: nothing has been acknowledged
    await act(async () => { release(outcomeFromResult(ok({ revision: 2 }))); });
    expect(h.result.current.saveState).toBe('saved');
    expect(h.result.current.dirty).toBe(false);
  });

  it('a second Save while one is in flight does not send twice', async () => {
    let release: (v: ReturnType<typeof outcomeFromResult>) => void = () => {};
    const onSave = vi.fn(() => new Promise<ReturnType<typeof outcomeFromResult>>((r) => { release = r; }));
    const h = renderHook(() => useEditor(() => 'a', { onSave }));
    edit(h, 'b');
    act(() => { h.result.current.save(); });
    let second = true;
    act(() => { second = h.result.current.save(); });
    expect(second).toBe(false);
    expect(onSave).toHaveBeenCalledTimes(1);
    await act(async () => { release({ ok: true }); });
  });

  it('a validation refusal keeps the page dirty and lists the server\'s reasons', async () => {
    const onSave = vi.fn(async () => outcomeFromResult(fail('validation', 'The change is not valid.', { 'securities[1].name': ['Name is required.'] })));
    const h = renderHook(() => useEditor(() => 'a', { onSave }));
    edit(h, 'b');
    await save(h);
    expect(h.result.current.saveState).toBe('unsaved');
    expect(h.result.current.dirty).toBe(true);
    expect(h.result.current.showErrors).toBe(true);
    expect(h.result.current.issues).toEqual([{ label: 'securities[1].name: Name is required.' }]);
    expect(h.result.current.conflict).toBe(false);
  });

  it('a stale revision sets conflict (Reload, not overwrite); editing again clears the reasons', async () => {
    const onSave = vi.fn(async () => outcomeFromResult(fail('conflict', 'The cap table changed since you opened it.')));
    const h = renderHook(() => useEditor(() => 'a', { onSave }));
    edit(h, 'b');
    await save(h);
    expect(h.result.current.conflict).toBe(true);
    expect(h.result.current.retryable).toBe(false);
    expect(h.result.current.issues).toHaveLength(1);
    edit(h, 'c');
    expect(h.result.current.conflict).toBe(false);
    expect(h.result.current.issues).toEqual([]);
  });

  it('after an outage Save can be retried without editing, and then succeeds', async () => {
    const onSave = vi.fn()
      .mockResolvedValueOnce(outcomeFromResult(fail('unavailable', 'The backend is not reachable.')))
      .mockResolvedValueOnce({ ok: true });
    const h = renderHook(() => useEditor(() => 'a', { onSave }));
    edit(h, 'b');
    await save(h);
    expect(h.result.current.retryable).toBe(true);
    expect(h.result.current.saveState).toBe('unsaved');
    await save(h); // no edit in between: the server's old answer must not block the retry
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(h.result.current.saveState).toBe('saved');
    expect(h.result.current.retryable).toBe(false);
    expect(h.result.current.issues).toEqual([]);
  });

  it('local validation still stops a send, and the server is never asked', async () => {
    const onSave = vi.fn(async () => ({ ok: true }) as const);
    const h = renderHook(() => useEditor(() => 'a', { onSave, validate: (d) => (d === 'bad' ? [{ label: 'Not allowed.' }] : []) }));
    edit(h, 'bad');
    await save(h);
    expect(onSave).not.toHaveBeenCalled();
    expect(h.result.current.showErrors).toBe(true);
    expect(h.result.current.issues).toEqual([{ label: 'Not allowed.' }]);
  });

  it('a read-only page cannot save and never asks the server', async () => {
    const onSave = vi.fn(async () => ({ ok: true }) as const);
    const h = renderHook(() => useEditor(() => 'a', { onSave, readOnly: true }));
    edit(h, 'b');
    expect(h.result.current.dirty).toBe(false); // edits are ignored
    await save(h);
    expect(onSave).not.toHaveBeenCalled();
  });
});
