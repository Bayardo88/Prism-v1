/** Calendar helpers for the engine. ISO dates in, numbers out; UTC throughout so no time zone shifts a day. */

const DAY_MS = 86_400_000;
export const DAYS_PER_YEAR = 365;

const ms = (iso: string): number => {
  const t = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(t)) throw new Error(`not an ISO date: ${iso}`);
  return t;
};

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export const daysBetween = (from: string, to: string): number => Math.round((ms(to) - ms(from)) / DAY_MS);

/**
 * Year fraction on actual/365. SIGNED: a date before the start gives a negative number.
 * (Some spreadsheet functions swap reversed dates and return a positive value, which makes a
 * security dated after the measurement date accrue; callers here check the order instead.)
 */
export const yearFrac = (from: string, to: string): number => daysBetween(from, to) / DAYS_PER_YEAR;

export const isBefore = (a: string, b: string): boolean => ms(a) < ms(b);

/** The next occurrence of month/day on or after `on` (a fiscal year end). Month is 1-12. */
export function nextFiscalYearEnd(on: string, month: number, day: number): string {
  const y = Number(on.slice(0, 4));
  const pad = (n: number) => String(n).padStart(2, '0');
  const thisYear = `${y}-${pad(month)}-${pad(day)}`;
  return isBefore(thisYear, on) ? `${y + 1}-${pad(month)}-${pad(day)}` : thisYear;
}

/** The same month and day `n` years later; a 29 February moves to 28 February in a non-leap year. */
export function addYears(iso: string, n: number): string {
  const y = Number(iso.slice(0, 4)) + n;
  const md = iso.slice(5);
  if (md === '02-29') {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return `${y}-${leap ? '02-29' : '02-28'}`;
  }
  return `${y}-${md}`;
}
