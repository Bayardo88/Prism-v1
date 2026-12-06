import { describe, expect, it } from 'vitest';
import { fail, ok } from './errors.js';
import { outcomeFromResult } from './outcome.js';

describe('outcomeFromResult', () => {
  it('an acknowledged save is ok', () => expect(outcomeFromResult(ok({ revision: 2 }))).toEqual({ ok: true }));
  it('a validation problem lists each field message, then nothing else', () => {
    const r = outcomeFromResult(fail('validation', 'The change is not valid.', { name: ['Name is required.'], shares: ['Shares must be 0 or more.'] }));
    expect(r).toEqual({ ok: false, issues: ['name: Name is required.', 'shares: Shares must be 0 or more.'], conflict: false, retryable: false });
  });
  it('a validation problem with no fields lists its message', () => {
    expect(outcomeFromResult(fail('validation', 'Bad input.'))).toMatchObject({ issues: ['Bad input.'] });
  });
  it('a conflict says so and is not retryable (retrying would overwrite)', () => {
    expect(outcomeFromResult(fail('conflict', 'Changed since you opened it.'))).toEqual({ ok: false, issues: ['Changed since you opened it.'], conflict: true, retryable: false });
  });
  it('an outage or a server fault is retryable', () => {
    expect(outcomeFromResult(fail('unavailable', 'The backend is not reachable.'))).toMatchObject({ conflict: false, retryable: true });
    expect(outcomeFromResult(fail('server', 'Something went wrong.'))).toMatchObject({ retryable: true });
  });
  it('no access and not found are not retryable', () => {
    expect(outcomeFromResult(fail('forbidden', 'View only.'))).toMatchObject({ retryable: false, issues: ['View only.'] });
    expect(outcomeFromResult(fail('not-found', 'Gone.'))).toMatchObject({ retryable: false });
  });
});
