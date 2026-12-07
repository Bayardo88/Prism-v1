/**
 * Dates as people read them in the product: US order, one format everywhere.
 *
 *   formatDate('2026-09-21')               → "09/21/2026"
 *   formatDateTime('2026-09-21T07:25:07')  → "09/21/2026 7:25:07 AM"
 *   parseUsDate('09/21/2026')              → '2026-09-21' (or undefined when it is not a real date)
 *
 * Strings carry ISO dates through the app; only these functions turn them into text, so a screen never
 * picks its own format and a native date input never decides it from the browser's locale (audit G2).
 */
const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-09-21" → "09/21/2026". Anything else is returned unchanged so a bad value is visible, not hidden. */
export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[2]}/${m[3]}/${m[1]}` : iso;
}

/** "2026-09-21T07:25:07" → "09/21/2026 7:25:07 AM" (a 12-hour clock, no timezone shift). */
export function formatDateTime(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(iso);
  if (!m) return iso;
  const h = Number(m[4]);
  const clock = `${h % 12 === 0 ? 12 : h % 12}:${m[5]}${m[6] ? `:${m[6]}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
  return `${m[2]}/${m[3]}/${m[1]} ${clock}`;
}

/** Typed "MM/DD/YYYY" (slashes, dashes or dots, one-digit month and day allowed) → ISO date, or undefined if it is not a real date. */
export function parseUsDate(text: string): string | undefined {
  const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*$/.exec(text);
  if (!m) return undefined;
  const month = Number(m[1]); const day = Number(m[2]); const year = Number(m[3]);
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return undefined;
  return `${year}-${pad(month)}-${pad(day)}`;
}
