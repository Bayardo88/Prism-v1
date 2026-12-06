/**
 * Company-level reads: financial statements, the cap table, and the waterfall with returns. Each reads stored
 * inputs, calls the engine, and returns Values. Nothing derived is stored.
 */
import {
  absent, fail, fromNumber, isValue, ok, ratio, value,
  type CapTableDto, type FinancialsDto, type FundHoldingDto, type FundReturnDto, type PayoutDto, type PeriodDto,
  type Principal, type Result, type Value, type WaterfallDto,
} from '../../../core/build/index.js';
import type { Db } from '../db.js';
import { accruedDividends, capTable as engineCapTable, fullyDiluted, fundOwnership, liquidationPreference, pikShares, type SecurityInput, type SecurityType } from '../engine/capTable.js';
import { addYears } from '../engine/dates.js';
import { growth, incomeStatement, interpolateTrailing } from '../engine/financials.js';
import { xirr, moic } from '../engine/returns.js';
import { waterfall, type WfSecurity } from '../engine/waterfall.js';
import { company, periodsOf } from './data.js';
import { capTableRefOf, refOf, resolveContext, type VersionQuery } from './versions.js';
import { plus, minus } from '../engine/financials.js';
import { valuationSummary } from './valuations.js';

export function financials(db: Db, p: Principal, companyId: string, q: VersionQuery = {}): Result<FinancialsDto> {
  const c = company(db, p, companyId);
  if (!c.ok) return c;
  const ctx = resolveContext(db, companyId, q);
  if (!ctx.ok) return ctx;
  const asOf = ctx.data.measurement;
  const rows = periodsOf(db, companyId, ctx.data.financial.uid);
  const fy = rows.filter((r) => r.kind === 'FY').sort((a, b) => a.period_end.localeCompare(b.period_end));
  const ltm = rows.find((r) => r.kind === 'LTM');
  const actual = fy.filter((r) => r.is_projection === 0);

  const growthOf = (r: (typeof rows)[number]): Value => {
    if (r.kind === 'FY') {
      const i = fy.indexOf(r);
      return i === 0 ? absent('not-applicable', 'no earlier year') : growth(fromNumber(fy[i - 1]!.revenue), fromNumber(r.revenue));
    }
    if (r.kind === 'NTM') return growth(fromNumber(ltm?.revenue ?? null), fromNumber(r.revenue));
    const [a, b] = actual.slice(-2);
    if (!a || !b || a.revenue === null || b.revenue === null) return absent('not-applicable', 'needs two actual years');
    const comparable = interpolateTrailing({ date: a.period_end, amount: a.revenue }, { date: b.period_end, amount: b.revenue }, addYears(asOf, -1));
    return growth(comparable, fromNumber(r.revenue));
  };

  const periods: PeriodDto[] = rows.map((r) => {
    const s = incomeStatement({
      revenue: r.revenue, costOfSales: r.cost_of_sales, operatingExpenses: r.operating_expenses, depreciation: r.depreciation,
      amortization: r.amortization, interest: r.interest, otherExpense: r.other_expense, taxes: r.taxes,
    });
    return {
      id: `${c.data.id}-${r.kind}-${r.period_end}`, kind: r.kind as PeriodDto['kind'], periodEnd: r.period_end, isProjection: r.is_projection === 1,
      revenue: s.revenue, costOfSales: fromNumber(r.cost_of_sales), operatingExpenses: fromNumber(r.operating_expenses),
      depreciation: fromNumber(r.depreciation), amortization: fromNumber(r.amortization), interest: fromNumber(r.interest),
      otherExpense: fromNumber(r.other_expense), taxes: fromNumber(r.taxes), capex: fromNumber(r.capex), intangibles: fromNumber(r.intangibles),
      nwc: fromNumber(r.nwc), cash: fromNumber(r.cash), debt: fromNumber(r.debt),
      grossProfit: s.grossProfit, ebitda: s.ebitda, ebit: s.ebit, pretaxIncome: s.pretaxIncome, netIncome: s.netIncome,
      grossMargin: s.grossMargin, ebitdaMargin: s.ebitdaMargin, netMargin: s.netMargin, revenueGrowth: growthOf(r),
    };
  }).sort((a, b) => a.periodEnd.localeCompare(b.periodEnd) || a.kind.localeCompare(b.kind));

  return ok({
    version: refOf(ctx.data.financial),
    company: { id: c.data.id, name: c.data.name, currency: c.data.currency, fiscalYearEnd: { month: c.data.fiscal_year_end_month, day: c.data.fiscal_year_end_day }, asOf: asOf },
    periods,
  });
}

interface SecRow {
  id: string; name: string; type: string; investment_date: string | null; shares: number | null; conversion_rate: number; original_issue_price: number | null;
  liquidation_multiple: number; seniority: number | null; participating: number; participation_cap: number | null; strike: number | null;
  dividend_rate: number | null; dividend_periods: number | null; dividend_pik: number; dividend_start: string | null;
}
interface HoldRow { fund_id: string; fund_name: string; security_id: string; shares: number; invested: number; invested_on: string }

const secRows = (db: Db, ctUid: string) =>
  db.prepare('SELECT * FROM securities WHERE cap_table_version_uid = ? ORDER BY position').all(ctUid) as unknown as SecRow[];

const toInput = (s: SecRow): SecurityInput => ({
  id: s.id, name: s.name, type: s.type as SecurityType, shares: s.shares, conversionRate: s.conversion_rate,
  originalIssuePrice: s.original_issue_price, liquidationMultiple: s.liquidation_multiple, strike: s.strike,
  dividend: s.dividend_rate !== null && s.dividend_start
    ? { rate: s.dividend_rate, periodsPerYear: s.dividend_periods ?? undefined, pik: s.dividend_pik === 1, investmentDate: s.dividend_start }
    : undefined,
});

const holdingsOf = (db: Db, ctUid: string) => db.prepare(
  'SELECT o.fund_id, f.name AS fund_name, o.security_id, o.shares, o.invested, o.invested_on FROM fund_ownership o JOIN funds f ON f.id = o.fund_id WHERE o.cap_table_version_uid = ? ORDER BY o.fund_id, o.security_id',
).all(ctUid) as unknown as HoldRow[];

export function capTable(db: Db, p: Principal, companyId: string, q: VersionQuery = {}): Result<CapTableDto> {
  const c = company(db, p, companyId);
  if (!c.ok) return c;
  const ctx = resolveContext(db, companyId, q);
  if (!ctx.ok) return ctx;
  const asOf = ctx.data.measurement;
  const rows = secRows(db, ctx.data.capTable.uid);
  const inputs = rows.map(toInput);
  const t = engineCapTable(inputs, asOf);
  const fdOf = new Map(inputs.map((s, i) => [s.id, t.rows[i]!.fullyDiluted]));

  const holdings: FundHoldingDto[] = holdingsOf(db, ctx.data.capTable.uid).map((h) => {
    const sec = rows.find((s) => s.id === h.security_id)!;
    const fd = fdOf.get(h.security_id)!;
    const asConverted = isValue(fd) && sec.shares ? value((h.shares / sec.shares) * fd.value) : absent('not-calculated', 'the security has no diluted shares');
    return {
      fundId: h.fund_id, fundName: h.fund_name, securityId: h.security_id, shares: value(h.shares), asConverted,
      ownership: fundOwnership(asConverted, t.totalFullyDiluted), invested: value(h.invested), investedOn: h.invested_on,
    };
  });

  return ok({
    version: capTableRefOf(ctx.data.capTable),
    company: { id: c.data.id, name: c.data.name, currency: c.data.currency },
    asOf: asOf,
    securities: rows.map((s, i) => ({
      id: s.id, name: s.name, type: s.type, investmentDate: s.investment_date, shares: fromNumber(s.shares), conversionRate: s.conversion_rate,
      originalIssuePrice: fromNumber(s.original_issue_price), liquidationMultiple: s.liquidation_multiple, seniority: s.seniority,
      participating: s.participating === 1, participationCap: fromNumber(s.participation_cap), strike: fromNumber(s.strike),
      accruedDividends: accruedDividends(inputs[i]!, asOf), fullyDiluted: t.rows[i]!.fullyDiluted,
      currentOwnership: t.rows[i]!.currentOwnership, fdOwnership: t.rows[i]!.fdOwnership, liquidationPreference: t.rows[i]!.liquidationPreference,
    })),
    totalFullyDiluted: t.totalFullyDiluted, totalOutstanding: t.totalOutstanding, holdings,
  });
}

/** The waterfall at the valuation's weighted equity value, or at `equity` if asked, and each fund's return. */
export function waterfallFor(db: Db, p: Principal, companyId: string, requested?: number, q: VersionQuery = {}): Result<WaterfallDto> {
  const c = company(db, p, companyId);
  if (!c.ok) return c;
  const ctx = resolveContext(db, companyId, q);
  if (!ctx.ok) return ctx;
  const asOf = ctx.data.measurement;
  if (requested !== undefined && !(Number.isFinite(requested) && requested >= 0)) {
    return fail('validation', 'The equity value must be a number of zero or more.', { equity: ['Enter an amount of zero or more.'] });
  }
  const rows = secRows(db, ctx.data.capTable.uid);
  const inputs = rows.map(toInput);

  let equity: Value;
  let source: WaterfallDto['equitySource'] = 'valuation';
  if (requested !== undefined) { equity = value(requested); source = 'requested'; }
  else {
    const v = valuationSummary(db, p, companyId);
    equity = v.ok ? v.data.weightedEquity : absent('not-calculated', 'the company has no valuation');
  }

  const ltm = periodsOf(db, companyId, ctx.data.financial.uid).find((x) => x.kind === 'LTM');
  const cash = fromNumber(ltm?.cash ?? null);
  const debt = fromNumber(ltm?.debt ?? null);
  const enterpriseValue = minus(plus(equity, debt), cash);
  const base: Omit<WaterfallDto, 'payouts' | 'commonPerShare' | 'converted' | 'exercised' | 'returns' | 'equity' | 'firmProceeds'> = {
    company: { id: c.data.id, name: c.data.name, currency: c.data.currency }, asOf, equitySource: source,
    capTableVersion: capTableRefOf(ctx.data.capTable),
    enterpriseValue, cash, debt,
  };
  if (!isValue(equity)) {
    const none = absent('not-calculated', 'no equity value');
    return ok({ ...base, equity, firmProceeds: none, payouts: [], commonPerShare: none, converted: [], exercised: [], returns: [] });
  }

  // Securities that take part: common, preferred (with PIK shares), options and warrants. Unissued options and notes do not.
  const wf: WfSecurity[] = [];
  const shareCount = new Map<string, number>();
  rows.forEach((s, i) => {
    const input = inputs[i]!;
    if (s.shares === null) return;
    if (s.type === 'common') { wf.push({ id: s.id, kind: 'common', shares: s.shares }); shareCount.set(s.id, s.shares); }
    else if (s.type === 'preferred' && s.original_issue_price !== null) {
      const pik = pikShares(input, accruedDividends(input, asOf));
      const extra = isValue(pik) ? pik.value : 0;
      const lp = liquidationPreference(input, asOf);
      const accrued = accruedDividends(input, asOf);
      // A PIK dividend is paid in shares, so it is not also a cash preference.
      const preference = s.shares * s.original_issue_price * s.liquidation_multiple + (s.dividend_pik === 1 || !isValue(accrued) ? 0 : accrued.value);
      void lp;
      wf.push({ id: s.id, kind: 'preferred', shares: s.shares + extra, seniority: s.seniority ?? 1, preference, conversionRate: s.conversion_rate, participating: s.participating === 1, participationCap: s.participation_cap });
      shareCount.set(s.id, s.shares + extra);
    } else if ((s.type === 'option' || s.type === 'warrant') && s.strike !== null) {
      wf.push({ id: s.id, kind: 'option', shares: s.shares, strike: s.strike });
      shareCount.set(s.id, s.shares);
    }
  });

  const r = waterfall(equity.value, wf);
  const amount = new Map(r.payouts.map((x) => [x.id, x.amount]));
  const payouts: PayoutDto[] = rows.map((s) => {
    const a = amount.get(s.id);
    const n = shareCount.get(s.id);
    return a === undefined || !n
      ? { securityId: s.id, name: s.name, amount: absent('not-applicable', 'does not take part in the waterfall'), perShare: absent('not-applicable', 'does not take part in the waterfall') }
      : { securityId: s.id, name: s.name, amount: value(a), perShare: ratio(value(a), value(n)) };
  });

  // Fund returns: a fund's share of each security's payout, against what it invested.
  const holds = holdingsOf(db, ctx.data.capTable.uid);
  const byFund = new Map<string, HoldRow[]>();
  for (const h of holds) byFund.set(h.fund_id, [...(byFund.get(h.fund_id) ?? []), h]);
  const table = engineCapTable(inputs, asOf);
  const fdOf = new Map(inputs.map((x, i) => [x.id, table.rows[i]!.fullyDiluted]));
  const returns: FundReturnDto[] = [...byFund.entries()].map(([fundId, hs]) => {
    const invested = hs.reduce((t, h) => t + h.invested, 0);
    const proceeds = hs.reduce((t, h) => {
      const n = shareCount.get(h.security_id);
      const a = amount.get(h.security_id);
      return n && a !== undefined ? t + (h.shares / n) * a : t;
    }, 0);
    const asConverted = hs.reduce((t, h) => {
      const fd = fdOf.get(h.security_id);
      const sec = rows.find((x) => x.id === h.security_id);
      return fd && isValue(fd) && sec?.shares ? t + (h.shares / sec.shares) * fd.value : t;
    }, 0);
    return {
      fundId, fundName: hs[0]!.fund_name, invested: value(invested), proceeds: value(proceeds), moic: moic(value(proceeds), value(invested)),
      irr: xirr([...hs.map((h) => ({ date: h.invested_on, amount: -h.invested })), { date: asOf, amount: proceeds }]),
      ownership: fundOwnership(value(asConverted), table.totalFullyDiluted),
    };
  });
  const firmProceeds = value(returns.reduce((t, f) => t + (f.proceeds as { value: number }).value, 0));

  return ok({
    ...base, equity, firmProceeds, payouts, commonPerShare: value(r.commonPerShare), converted: r.converted, exercised: r.exercised, returns,
  });
}

export { fullyDiluted };
