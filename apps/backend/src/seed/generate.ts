/**
 * Placeholder data for one company, generated deterministically from its record. The same id gives the
 * same rows every time. Rules, so nothing a screen shows is an empty cell:
 *  - financial statements for two actual years, the LTM and NTM at the measurement date, five projected years
 *  - exactly `record.securities` securities, with fund ownership matching the record's ownership percentage
 *  - for an active company, one valuation whose weighted equity equals the record's equity value, by solving one
 *    approach's multiple (the others are derived from their own inputs)
 *  - documents, an audit trail, and daily NAV where the record says the company has one
 *  Exited and written-off companies have no current valuation (docs/backend/seam-inventory.md §4).
 */
import { isValue } from '../../../core/build/index.js';
import { addYears, daysBetween, nextFiscalYearEnd } from '../engine/dates.js';
import { approachEv, type ApproachSpec, type SubjectMetrics } from '../engine/approachValue.js';
import { dcf } from '../engine/dcf.js';
import { buildDcfInput, ebitdaOf, type DcfParams, type PeriodRow } from '../engine/dcfBuild.js';
import { hash, rng, type Rng } from './rng.js';

export interface CompanyRecord {
  id: string; name: string; sector: string; stage: string; status: string; founded: number; fundId: string;
  investmentDate: string; asOf: string; valuationStatus: string; valuationMethod: string;
  invested: number; fairValue: number; ownershipPct: number; equityValue: number;
  revenueLtm: number; ebitdaLtm: number; securities: number; dailyNav: boolean;
  lastRound: { type: string; date: string; pricePerShare: number };
}
export interface UserRow { id: string; name: string; role: string }
export interface Context { fundIds: readonly string[]; users: readonly UserRow[] }

type Row = Record<string, string | number | null>;
export interface CompanyData {
  fiscalYearEnd: { month: number; day: number };
  periods: Row[];
  securities: Row[];
  fundOwnership: Row[];
  valuation?: { row: Row; approaches: Row[]; comps: Row[]; scenarios: Row[]; weights: Row[] };
  documents: Row[];
  audit: Row[];
  nav: Row[];
}

const STAGE_GROWTH: Record<string, [number, number]> = {
  Seed: [0.8, 1.8], 'Series A': [0.6, 1.2], 'Series B': [0.4, 0.9], 'Series C': [0.3, 0.6], 'Series D': [0.2, 0.45], Growth: [0.15, 0.35], 'Pre-IPO': [0.15, 0.3],
};
const ROUND = (n: number, dp = 0) => { const f = 10 ** dp; return Math.round(n * f) / f; };

/** The last fiscal year end on or before a date, and the first one strictly after it. */
export function fiscalEnds(on: string, month: number, day: number): { last: string; nextAfter: string } {
  const next = nextFiscalYearEnd(on, month, day);
  if (next === on) return { last: on, nextAfter: addYears(on, 1) };
  return { last: addYears(next, -1), nextAfter: next };
}

function financials(rec: CompanyRecord, r: Rng, fye: { month: number; day: number }): Row[] {
  const [gLo, gHi] = STAGE_GROWTH[rec.stage] ?? [0.3, 0.6];
  const g0 = r.between(gLo, gHi);
  const gm = r.between(0.4, 0.8);
  const ltmRev = rec.revenueLtm;
  const m0 = rec.ebitdaLtm / ltmRev;
  const target = Math.min(r.between(0.12, 0.3), gm - 0.08);
  const { last, nextAfter } = fiscalEnds(rec.asOf, fye.month, fye.day);
  const frac = daysBetween(last, rec.asOf) / 365;
  const debtRate = r.between(0.05, 0.1);
  const cashPct = r.between(0.1, 0.4);
  const debtPct = r.between(0.05, 0.3);
  const depPct = r.between(0.01, 0.03);
  const amPct = r.between(0, 0.012);
  const capexPct = r.between(0.02, 0.05);
  const intPct = r.between(0, 0.02);
  const nwcPct = r.between(0.05, 0.15);
  const tax = 0.25;

  const line = (id: string, kind: string, end: string, projection: boolean, rev: number, margin: number): Row => {
    const m = Math.min(margin, gm - 0.05);
    const gp = rev * gm;
    const ebitda = rev * m;
    const dep = rev * depPct;
    const am = rev * amPct;
    const ebit = ebitda - dep - am;
    const debt = rev * debtPct;
    const interest = debt * debtRate;
    const other = 0;
    const pretax = ebit - interest - other;
    return {
      id, company_id: rec.id, kind, period_end: end, is_projection: projection ? 1 : 0,
      revenue: ROUND(rev, 2), cost_of_sales: ROUND(rev - gp, 2), operating_expenses: ROUND(gp - ebitda, 2),
      depreciation: ROUND(dep, 2), amortization: ROUND(am, 2), interest: ROUND(interest, 2), other_expense: other,
      taxes: ROUND(Math.max(pretax * tax, 0), 2), capex: ROUND(rev * capexPct, 2), intangibles: ROUND(rev * intPct, 2),
      nwc: ROUND(rev * nwcPct, 2), cash: ROUND(rev * cashPct, 2), debt: ROUND(debt, 2),
    };
  };

  const rows: Row[] = [];
  const fy0Rev = ltmRev / (1 + g0 * frac);
  const fy1Rev = fy0Rev / (1 + g0 * r.between(1, 1.4));
  rows.push(line(`${rec.id}-fy-a2`, 'FY', addYears(last, -1), false, fy1Rev, m0 - 0.06));
  rows.push(line(`${rec.id}-fy-a1`, 'FY', last, false, fy0Rev, m0 - 0.02));
  rows.push(line(`${rec.id}-ltm`, 'LTM', rec.asOf, false, ltmRev, m0));
  rows.push(line(`${rec.id}-ntm`, 'NTM', addYears(rec.asOf, 1), true, ltmRev * (1 + g0), m0 + (target - m0) * 0.3));
  let rev = ltmRev;
  let margin = m0;
  let g = g0;
  let prevEnd = rec.asOf;
  for (let k = 1; k <= 5; k++) {
    const end = k === 1 ? nextAfter : addYears(nextAfter, k - 1);
    const years = daysBetween(prevEnd, end) / 365;
    rev = rev * (1 + g * years);
    margin = margin + (target - margin) * 0.35;
    g *= 0.8;
    prevEnd = end;
    rows.push(line(`${rec.id}-fy-p${k}`, 'FY', end, true, rev, margin));
  }
  return rows;
}

const SEQ = ['common', 'preferred', 'option', 'unissued-options', 'preferred', 'preferred', 'warrant', 'preferred', 'note'] as const;

function capitalStructure(rec: CompanyRecord, r: Rng): { securities: Row[]; ownership: Row[]; fd: number } {
  const types = SEQ.slice(0, Math.max(2, Math.min(9, rec.securities)));
  const T = Math.max(1000, Math.round(rec.equityValue / rec.lastRound.pricePerShare));
  const pps = rec.lastRound.pricePerShare;
  const prefCount = types.filter((t) => t === 'preferred').length;
  const frac = (t: string) => ({ option: r.between(0.06, 0.1), 'unissued-options': r.between(0.03, 0.06), warrant: r.between(0.01, 0.02), note: r.between(0.01, 0.03) } as Record<string, number>)[t] ?? 0;
  const side = types.reduce((s, t) => (t === 'preferred' || t === 'common' ? s : s + frac(t)), 0);
  const prefTotal = prefCount === 0 ? 0 : Math.min(0.55, 0.14 * prefCount);
  const weights = Array.from({ length: prefCount }, () => r.between(0.7, 1.3));
  const wSum = weights.reduce((a, b) => a + b, 0) || 1;
  const commonFrac = 1 - side - prefTotal;
  const startDate = rec.lastRound.date < rec.asOf ? rec.lastRound.date : rec.investmentDate;

  const securities: Row[] = [];
  let p = 0;
  types.forEach((t, i) => {
    const id = `${rec.id}-sec-${i + 1}`;
    const base: Row = { id, company_id: rec.id, position: i, conversion_rate: 1, liquidation_multiple: 1, participating: 0, dividend_pik: 0 };
    if (t === 'common') {
      securities.push({ ...base, name: 'Common Stock', type: t, shares: Math.round(commonFrac * T), original_issue_price: ROUND(pps * 0.2, 4) });
    } else if (t === 'preferred') {
      const conv = r.chance(0.8) ? 1 : 1.25;
      const share = (prefTotal * weights[p]!) / wSum;
      const oip = ROUND(pps * ((p + 1) / (prefCount + 1)) * r.between(0.85, 1.1), 4);
      const pays = r.chance(0.35);
      const part = r.chance(0.2);
      // Each earlier round is two years before the next, ending at the last round (never after the measurement date).
      const invDate = addYears(startDate, -2 * (prefCount - 1 - p));
      securities.push({
        ...base, name: p === 0 ? 'Series Seed Preferred' : `Series ${String.fromCharCode(64 + p)} Preferred`, type: t, investment_date: invDate,
        shares: Math.round((share * T) / conv), conversion_rate: conv, original_issue_price: oip,
        seniority: prefCount - p, participating: part ? 1 : 0, participation_cap: part && r.chance(0.5) ? ROUND(3 * oip * ((share * T) / conv), 2) : null,
        dividend_rate: pays ? ROUND(r.between(0.04, 0.08), 4) : null, dividend_periods: pays && r.chance(0.5) ? 4 : null,
        dividend_pik: pays && r.chance(0.5) ? 1 : 0, dividend_start: pays ? invDate : null,
      });
      p++;
    } else if (t === 'option') {
      securities.push({ ...base, name: 'Options (Equity Plan)', type: t, shares: Math.round(frac(t) * T), strike: ROUND(pps * r.between(0.1, 0.5), 4) });
    } else if (t === 'unissued-options') {
      securities.push({ ...base, name: 'Unissued Options', type: t, shares: Math.round(frac(t) * T) });
    } else if (t === 'warrant') {
      securities.push({ ...base, name: 'Warrants', type: t, shares: Math.round(frac(t) * T), strike: ROUND(pps * r.between(0.6, 1.2), 4) });
    } else {
      securities.push({ ...base, name: 'Convertible Note', type: t, shares: Math.round(frac(t) * T) });
    }
  });

  // Fund ownership: the record's own fund holds the record's ownership percentage of the diluted shares.
  const fdOf = (s: Row) => (s.shares as number) * ((s.type === 'preferred' || s.type === 'warrant') ? (s.conversion_rate as number) : 1);
  const totalFd = securities.reduce((a, s) => a + fdOf(s), 0);
  const holdable = securities.filter((s) => s.type === 'common' || s.type === 'preferred');
  const holdableFd = holdable.reduce((a, s) => a + fdOf(s), 0);
  const q = Math.min(0.95, (rec.ownershipPct / 100) * (totalFd / holdableFd));
  const wts = holdable.map((s) => (s.shares as number) * q * ((s.original_issue_price as number) || pps * 0.2));
  const wTot = wts.reduce((a, b) => a + b, 0) || 1;
  const ownership: Row[] = holdable.map((s, i) => ({
    company_id: rec.id, fund_id: rec.fundId, security_id: s.id as string,
    shares: Math.round((s.shares as number) * q), invested: ROUND((rec.invested * wts[i]!) / wTot, 2), invested_on: rec.investmentDate,
  }));
  return { securities, ownership, fd: totalFd };
}

const addCoInvestor = (rec: CompanyRecord, ctx: Context, securities: Row[], r: Rng): Row[] => {
  if (hash(rec.id) % 3 !== 0) return [];
  const other = ctx.fundIds.filter((f) => f !== rec.fundId);
  if (other.length === 0) return [];
  const fund = other[hash(rec.id + 'x') % other.length]!;
  return securities.filter((s) => s.type === 'preferred').slice(-2).map((s) => {
    const shares = Math.round((s.shares as number) * r.between(0.03, 0.08));
    return { company_id: rec.id, fund_id: fund, security_id: s.id as string, shares, invested: ROUND(shares * (s.original_issue_price as number), 2), invested_on: rec.lastRound.date < rec.asOf ? rec.lastRound.date : rec.investmentDate };
  });
};

function valuation(rec: CompanyRecord, r: Rng, periods: Row[]): CompanyData['valuation'] {
  const ltm = periods.find((p) => p.kind === 'LTM')!;
  const ntm = periods.find((p) => p.kind === 'NTM')!;
  const subject: SubjectMetrics = {
    ltmRevenue: ltm.revenue as number, ntmRevenue: ntm.revenue as number,
    ltmEbitda: ebitdaOf(ltm as unknown as PeriodRow), ntmEbitda: ebitdaOf(ntm as unknown as PeriodRow),
  };
  const debt = ltm.debt as number;
  const cash = ltm.cash as number;
  const targetEquity = rec.equityValue;
  const targetEv = targetEquity + debt - cash;
  const vid = `${rec.id}-val-1`;

  const appr = (suffix: string, type: string, name: string, extra: Row = {}): Row => ({
    id: `${rec.id}-${suffix}`, valuation_id: vid, type, name, calibrated: 0, position: 0,
    metric: null, selection: null, specified_multiple: null, entered_ev: null, cost_of_equity: null, cost_of_debt: null, debt_weight: null,
    tax_rate: null, terminal_method: null, terminal_growth: null, terminal_multiple: null, nol_pre: null, nol_post: null, ...extra,
  });
  const comps: Row[] = [];
  const compsFor = (approachId: string, base: number, metric: 'ltm-revenue' | 'ntm-revenue', count: number) => {
    for (let i = 0; i < count; i++) {
      const revenue = ROUND(r.between(5e7, 2e9));
      const ev = ROUND(revenue * base * r.between(0.7, 1.3));
      comps.push({ id: `${approachId}-c${i + 1}`, approach_id: approachId, name: `${r.pick(['Apex', 'Northwind', 'Helio', 'Vertex', 'Quanta', 'Lumen', 'Cobalt', 'Meridian', 'Orbit', 'Zenith'])} ${r.pick(['Systems', 'Labs', 'Group', 'Holdings', 'Technologies'])} ${i + 1}`,
        ev, revenue, ebitda: ROUND(revenue * r.between(-0.05, 0.3)), enabled: i === count - 1 && r.chance(0.3) ? 0 : 1, position: i });
    }
    void metric;
  };
  const evOf = (a: Row, extraDcf?: ApproachSpec['dcf']) => approachEv({
    type: a.type as string, metric: a.metric as ApproachSpec['metric'], selection: a.selection as ApproachSpec['selection'],
    specifiedMultiple: a.specified_multiple as number | null, enteredEv: a.entered_ev as number | null,
    comps: comps.filter((c) => c.approach_id === a.id).map((c) => ({ ev: c.ev as number, revenue: c.revenue as number, ebitda: c.ebitda as number, enabled: c.enabled === 1 })), dcf: extraDcf,
  }, subject);

  const approaches: Row[] = [];
  let weights: Record<string, number> = {};
  const net = debt - cash;
  const equityOf = (v: ReturnType<typeof approachEv>) => (isValue(v) ? v.value - net : NaN);

  // The solving approach: a Guideline Public Companies approach whose specified multiple makes the weighted equity match the record.
  const solve = (others: Array<{ a: Row; w: number; eq: number }>, wG: number): Row | undefined => {
    const eqG = (targetEquity - others.reduce((s, o) => s + o.w * o.eq, 0)) / wG;
    const evG = eqG + net;
    if (!(eqG > 0) || !(evG > 0) || !subject.ntmRevenue) return undefined;
    return appr('gpc', 'gpc', 'Guideline Public Companies', { metric: 'ntm-revenue', selection: 'specified', specified_multiple: evG / subject.ntmRevenue });
  };
  const place = (list: Array<{ a: Row; w: number; calibrated?: boolean }>) => {
    list.forEach(({ a, w, calibrated }, i) => { a.position = i; if (calibrated) a.calibrated = 1; approaches.push(a); weights[a.id as string] = calibrated ? 0 : w; });
  };

  const method = rec.valuationMethod;
  const mbRev = targetEv / (subject.ltmRevenue as number);
  const fallback = () => {
    const g = solve([], 1);
    if (g) { place([{ a: g, w: 1 }]); return; }
    place([{ a: appr('external', 'external', 'External Valuation', { entered_ev: targetEv }), w: 1 }]);
  };

  if (method === 'External Valuation') {
    place([{ a: appr('external', 'external', 'External Valuation', { entered_ev: targetEv }), w: 1 }]);
  } else if (method === 'Income Approach') {
    // Scale the forecast EBITDA so the DCF lands near the target, then let the comps approach take the rest.
    const params: DcfParams = {
      cost_of_equity: ROUND(r.between(0.13, 0.2), 4), cost_of_debt: ROUND(r.between(0.06, 0.1), 4), debt_weight: ROUND(r.between(0.05, 0.25), 4),
      tax_rate: 0.25, terminal_method: 'perpetuity', terminal_growth: ROUND(r.between(0.02, 0.04), 4), terminal_multiple: null, nol_pre: null, nol_post: null,
    };
    const want = targetEv * r.between(0.85, 1.15);
    const scaled = (k: number): PeriodRow[] => periods.map((p) => (p.kind === 'FY' && p.is_projection === 1
      ? { ...(p as unknown as PeriodRow), operating_expenses: (p.revenue as number) - (p.cost_of_sales as number) - ((ebitdaOf(p as unknown as PeriodRow) as number) * k + 0) }
      : (p as unknown as PeriodRow)));
    const evAt = (k: number) => { const inp = buildDcfInput(scaled(k), rec.asOf, params); const v = inp ? dcf(inp).enterpriseValue : undefined; return v && isValue(v) ? v.value : NaN; };
    let lo = 0.01; let hi = 400;
    for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; const e = evAt(mid); if (Number.isNaN(e)) break; if (e < want) lo = mid; else hi = mid; }
    const k = (lo + hi) / 2;
    const ok = Math.abs(evAt(k) - want) / want < 0.01 && k > 0.01 && k < 399;
    if (ok) {
      // Persist the scaled projections as the company's forecast.
      for (const row of periods) if (row.kind === 'FY' && row.is_projection === 1) {
        const e = ebitdaOf(row as unknown as PeriodRow) as number;
        row.operating_expenses = ROUND((row.revenue as number) - (row.cost_of_sales as number) - e * k, 2);
      }
      const dcfRow = appr('dcf', 'dcf', 'Discounted Cash Flow', { ...params });
      const dcfInput = buildDcfInput(periods as unknown as PeriodRow[], rec.asOf, params);
      const eqD = equityOf(approachEv({ type: 'dcf', metric: null, selection: null, specifiedMultiple: null, enteredEv: null, comps: [], dcf: dcfInput }, subject));
      const g = Number.isNaN(eqD) ? undefined : solve([{ a: dcfRow, w: 0.5, eq: eqD }], 0.5);
      if (g) place([{ a: dcfRow, w: 0.5 }, { a: g, w: 0.5 }]); else fallback();
    } else fallback();
  } else {
    const isTx = method === 'Recent Transaction';
    const other = appr(isTx ? 'transactions' : 'ma', isTx ? 'transaction-comps' : 'ma-comps', isTx ? 'Precedent Transactions' : 'M&A Comps', { metric: 'ltm-revenue', selection: 'median' });
    compsFor(other.id as string, mbRev, 'ltm-revenue', r.int(6, 9));
    const eqO = equityOf(evOf(other));
    const wO = isTx ? 0.6 : 0.4;
    const g = Number.isNaN(eqO) ? undefined : solve([{ a: other, w: wO, eq: eqO }], 1 - wO);
    if (g) {
      if (method === 'Backsolve') place([{ a: g, w: 1 - wO }, { a: other, w: wO }, { a: appr('backsolve', 'backsolve', 'Backsolve', { entered_ev: targetEv }), w: 0, calibrated: true }]);
      else place([{ a: g, w: 1 - wO }, { a: other, w: wO }]);
    } else { comps.length = 0; fallback(); }
  }

  // Comparable rows for the solving approach (it uses a specified multiple, but its peer set is shown).
  for (const a of approaches) if (a.type === 'gpc') compsFor(a.id as string, targetEv / (subject.ntmRevenue as number), 'ntm-revenue', r.int(6, 9));

  const twoScenarios = hash(rec.id) % 2 === 1;
  const scenarios: Row[] = twoScenarios
    ? [{ id: `${vid}-s1`, valuation_id: vid, method: 'Waterfall', probability: 0.75, position: 0 }, { id: `${vid}-s2`, valuation_id: vid, method: 'OPM', probability: 0.25, position: 1 }]
    : [{ id: `${vid}-s1`, valuation_id: vid, method: 'Waterfall', probability: 1, position: 0 }];
  const wrows: Row[] = scenarios.flatMap((s) => approaches.map((a) => ({ scenario_id: s.id as string, approach_id: a.id as string, weight: weights[a.id as string] ?? 0 })));
  return {
    row: { id: vid, company_id: rec.id, measurement_date: rec.asOf, name: 'Valuation 1', status: rec.valuationStatus, currency: 'USD', debt, cash },
    approaches, comps, scenarios, weights: wrows,
  };
}

const DOC_KINDS = ['Valuation Report', 'Financial Statements', 'Cap Table', 'Board Deck', 'Term Sheet', 'Compliance Certificate'];
const ACTIONS: Array<[string, string]> = [
  ['Edited', 'approach weight'], ['Published', 'valuation'], ['Updated', 'cap table'], ['Added', 'financial statements'],
  ['Exported', 'report'], ['Changed', 'measurement date'], ['Uploaded', 'document'], ['Reviewed', 'valuation'],
];

function supporting(rec: CompanyRecord, r: Rng, ctx: Context) {
  const documents: Row[] = Array.from({ length: r.int(3, 6) }, (_, i) => {
    const kind = DOC_KINDS[(i + hash(rec.id)) % DOC_KINDS.length]!;
    return { id: `${rec.id}-doc-${i + 1}`, company_id: rec.id, name: `${rec.name} ${kind} ${rec.asOf.slice(0, 4)}`, kind, added_on: addDays(rec.asOf, -r.int(1, 120)), size_kb: r.int(120, 9000), status: r.chance(0.9) ? 'Processed' : 'Processing' };
  });
  const audit: Row[] = Array.from({ length: r.int(6, 12) }, (_, i) => {
    const [verb, what] = r.pick(ACTIONS);
    const user = ctx.users[(i + hash(rec.id)) % ctx.users.length]!;
    const day = addDays(rec.asOf, -r.int(0, 90));
    return { id: `${rec.id}-aud-${i + 1}`, company_id: rec.id, user_id: user.id, action: verb, entity: what, at: `${day}T${String(r.int(8, 18)).padStart(2, '0')}:${String(r.int(0, 59)).padStart(2, '0')}:00Z` };
  });
  return { documents, audit };
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function dailyNav(rec: CompanyRecord, r: Rng): Row[] {
  if (!rec.dailyNav || rec.status !== 'active') return [];
  const out: Row[] = [];
  let nav = rec.lastRound.pricePerShare;
  const dates: string[] = [];
  for (let back = 0; dates.length < 30; back++) {
    const d = addDays(rec.asOf, -back);
    const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (dow !== 0 && dow !== 6) dates.push(d);
  }
  dates.reverse().forEach((d) => { nav *= 1 + r.between(-0.012, 0.012); out.push({ company_id: rec.id, date: d, nav_per_share: ROUND(nav, 4) }); });
  return out;
}

export function generateCompany(rec: CompanyRecord, ctx: Context): CompanyData {
  const r = rng(hash(rec.id));
  const fye = hash(rec.id + 'fy') % 10 < 7 ? { month: 12, day: 31 } : { month: 6, day: 30 };
  const periods = financials(rec, r, fye);
  const cap = capitalStructure(rec, r);
  const fundOwnership = [...cap.ownership, ...addCoInvestor(rec, ctx, cap.securities, r)];
  const val = rec.status === 'active' ? valuation(rec, r, periods) : undefined;
  const { documents, audit } = supporting(rec, r, ctx);
  return { fiscalYearEnd: fye, periods, securities: cap.securities, fundOwnership, valuation: val, documents, audit, nav: dailyNav(rec, r) };
}
