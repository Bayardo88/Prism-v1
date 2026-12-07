import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime, parseUsDate } from './dates.js';

describe('dates', () => {
  it('formats an ISO date in US order', () => expect(formatDate('2026-09-21')).toBe('09/21/2026'));
  it('formats a date and time on a 12-hour clock', () => {
    expect(formatDateTime('2026-09-21T07:25:07')).toBe('09/21/2026 7:25:07 AM');
    expect(formatDateTime('2026-09-21T16:00:00')).toBe('09/21/2026 4:00:00 PM');
    expect(formatDateTime('2026-09-21T00:05')).toBe('09/21/2026 12:05 AM');
  });
  it('leaves a value it cannot read as it is', () => expect(formatDate('soon')).toBe('soon'));
  it('parses typed US dates and rejects impossible ones', () => {
    expect(parseUsDate('9/1/2026')).toBe('2026-09-01');
    expect(parseUsDate('09-21-2026')).toBe('2026-09-21');
    expect(parseUsDate('21/09/2026')).toBeUndefined();
    expect(parseUsDate('02/30/2026')).toBeUndefined();
  });
});
