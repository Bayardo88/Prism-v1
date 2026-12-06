/**
 * An illustrative liquidation waterfall. Textbook rules; finance sign-off pending (P6), so figures are illustrative.
 *
 *  1. Non-converting preferred is paid its preference by seniority. A lower rank is paid only from what the ranks
 *     above leave; holders of the same rank share pro rata to their preference.
 *  2. What remains goes to common, converted preferred, exercised options, and participating preferred
 *     (as converted), per share. A participating preferred with a cap stops at that total (preference + share).
 *  3. A non-participating preferred converts when its as-converted share beats its preference. An option is
 *     exercised when the common value per share exceeds its strike; the strike is paid in, then payouts are
 *     reported net of it. Conversion and exercise are found by iterating to a fixed point.
 *
 * Payouts always add up to the equity value (checked in the tests). Equity at or below zero pays nothing.
 */
export interface WfSecurity {
  id: string;
  kind: 'preferred' | 'common' | 'option';
  shares: number;
  /** Preferred only. 1 is the most senior; equal ranks are paid pari passu. */
  seniority?: number;
  /** Preferred only: the total preference in currency, accrued dividends included. */
  preference?: number;
  /** Common shares per preferred share on conversion. Default 1. */
  conversionRate?: number;
  participating?: boolean;
  /** Total a participating preferred can receive (preference + participation); null or omitted is uncapped. */
  participationCap?: number | null;
  /** Options only. */
  strike?: number;
}

export interface WfResult {
  payouts: Array<{ id: string; amount: number }>;
  /** Value per common share. */
  commonPerShare: number;
  converted: string[];
  exercised: string[];
}

export function waterfall(equity: number, securities: readonly WfSecurity[]): WfResult {
  if (!(equity > 0)) return { payouts: securities.map((s) => ({ id: s.id, amount: 0 })), commonPerShare: 0, converted: [], exercised: [] };

  const prefs = securities.filter((s) => s.kind === 'preferred');
  const conv = (s: WfSecurity) => s.shares * (s.conversionRate ?? 1);
  let converted = new Set<string>();
  let exercised = new Set<string>();

  const run = (cv: Set<string>, ex: Set<string>) => {
    const strikeIn = securities.filter((s) => s.kind === 'option' && ex.has(s.id)).reduce((t, s) => t + s.shares * (s.strike ?? 0), 0);
    let remaining = equity + strikeIn;
    const pay = new Map<string, number>(securities.map((s) => [s.id, 0]));

    // Preferences by seniority among the preferred that did not convert.
    const holding = prefs.filter((s) => !cv.has(s.id));
    const ranks = [...new Set(holding.map((s) => s.seniority ?? 1))].sort((a, b) => a - b);
    for (const rank of ranks) {
      const tier = holding.filter((s) => (s.seniority ?? 1) === rank);
      const owed = tier.reduce((t, s) => t + (s.preference ?? 0), 0);
      const paid = Math.min(remaining, owed);
      for (const s of tier) pay.set(s.id, owed === 0 ? 0 : (paid * (s.preference ?? 0)) / owed);
      remaining -= paid;
    }

    // Residual, shared per share; a capped participant leaves the pool at its cap.
    const sharers = securities.filter((s) =>
      s.kind === 'common' || (s.kind === 'option' && ex.has(s.id)) || (s.kind === 'preferred' && (cv.has(s.id) || s.participating)));
    const weight = (s: WfSecurity) => (s.kind === 'preferred' ? conv(s) : s.shares);
    let pool = new Set(sharers.map((s) => s.id));
    let perShare = 0;
    for (let guard = 0; guard < sharers.length + 1; guard++) {
      const w = sharers.filter((s) => pool.has(s.id)).reduce((t, s) => t + weight(s), 0);
      perShare = w === 0 ? 0 : remaining / w;
      const capped = sharers.filter((s) => pool.has(s.id) && s.kind === 'preferred' && !cv.has(s.id) && s.participating && s.participationCap != null
        && (pay.get(s.id) ?? 0) + weight(s) * perShare > (s.participationCap as number));
      if (capped.length === 0) break;
      for (const s of capped) {
        const room = Math.max((s.participationCap as number) - (pay.get(s.id) ?? 0), 0);
        pay.set(s.id, (pay.get(s.id) ?? 0) + room);
        remaining -= room;
        pool.delete(s.id);
      }
    }
    for (const s of sharers) {
      if (!pool.has(s.id)) continue;
      pay.set(s.id, (pay.get(s.id) ?? 0) + weight(s) * perShare);
    }
    // Options are reported net of the strike they paid in.
    for (const s of securities) if (s.kind === 'option' && ex.has(s.id)) pay.set(s.id, (pay.get(s.id) ?? 0) - s.shares * (s.strike ?? 0));
    return { pay, perShare };
  };

  let result = run(converted, exercised);
  for (let i = 0; i < 2 * securities.length + 2; i++) {
    const nextConv = new Set(converted);
    for (const s of prefs) {
      if (s.participating) continue;
      // Convert when the as-converted value at the current price beats the preference actually received.
      if (conv(s) * result.perShare > (result.pay.get(s.id) ?? 0) && !converted.has(s.id)) nextConv.add(s.id);
    }
    const nextEx = new Set<string>();
    for (const s of securities) if (s.kind === 'option' && result.perShare > (s.strike ?? 0)) nextEx.add(s.id);
    const same = nextConv.size === converted.size && nextEx.size === exercised.size && [...nextEx].every((x) => exercised.has(x));
    if (same) break;
    converted = nextConv;
    exercised = nextEx;
    result = run(converted, exercised);
  }

  return {
    payouts: securities.map((s) => ({ id: s.id, amount: result.pay.get(s.id) ?? 0 })),
    commonPerShare: result.perShare,
    converted: [...converted],
    exercised: [...exercised],
  };
}
