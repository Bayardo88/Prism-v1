/**
 * Financial statements: totals, margins and growth. Pure functions over `Value`.
 *
 *   Gross profit = Revenue − Cost of sales      EBITDA = Gross profit − Operating expenses
 *   EBIT = EBITDA − (Depreciation + Amortization)
 *   Pretax = EBIT − (Interest + Other expense)  Net income = Pretax − Taxes
 *   Margin = X ÷ Revenue          Growth = Current ÷ Previous − 1
 *
 * Rules: a missing input makes what depends on it `not-calculated`, never 0 (a blank is not a zero).
 * A margin over zero revenue and a growth over a zero base are `not-applicable`, never 0%.
 * Costs are entered as positive amounts.
 */
import { absent, fromNumber, isValue, ratio, value, type Value } from '../../../core/build/index.js';
import { daysBetween } from './dates.js';

export interface PeriodInput {
  revenue: number | null;
  costOfSales: number | null;
  operatingExpenses: number | null;
  depreciation: number | null;
  amortization: number | null;
  interest: number | null;
  otherExpense: number | null;
  taxes: number | null;
}

export interface PeriodResult {
  revenue: Value;
  grossProfit: Value;
  ebitda: Value;
  ebit: Value;
  pretaxIncome: Value;
  netIncome: Value;
  grossMargin: Value;
  ebitdaMargin: Value;
  netMargin: Value;
}

/** a − b, or `not-calculated` when either is absent. */
export function minus(a: Value, b: Value): Value {
  if (!isValue(a) || !isValue(b)) return absent('not-calculated', 'an input is missing');
  return value(a.value - b.value);
}
/** a + b, or `not-calculated` when either is absent. */
export function plus(a: Value, b: Value): Value {
  if (!isValue(a) || !isValue(b)) return absent('not-calculated', 'an input is missing');
  return value(a.value + b.value);
}

export function incomeStatement(p: PeriodInput): PeriodResult {
  const revenue = fromNumber(p.revenue);
  const grossProfit = minus(revenue, fromNumber(p.costOfSales));
  const ebitda = minus(grossProfit, fromNumber(p.operatingExpenses));
  const ebit = minus(ebitda, plus(fromNumber(p.depreciation), fromNumber(p.amortization)));
  const pretaxIncome = minus(ebit, plus(fromNumber(p.interest), fromNumber(p.otherExpense)));
  const netIncome = minus(pretaxIncome, fromNumber(p.taxes));
  return {
    revenue, grossProfit, ebitda, ebit, pretaxIncome, netIncome,
    grossMargin: ratio(grossProfit, revenue),
    ebitdaMargin: ratio(ebitda, revenue),
    netMargin: ratio(netIncome, revenue),
  };
}

/** Growth from `previous` to `current`: a zero or missing base is `not-applicable` / absent, never 0%. */
export function growth(previous: Value, current: Value): Value {
  const r = ratio(current, previous);
  return isValue(r) ? value(r.value - 1) : r;
}

export interface DatedAmount { date: string; amount: number }

/**
 * A trailing-twelve-month figure at `at`, between two fiscal-year figures: linear interpolation by days.
 * `a` and `b` are consecutive year-ends with `a.date <= at <= b.date`.
 */
export function interpolateTrailing(a: DatedAmount, b: DatedAmount, at: string): Value {
  const span = daysBetween(a.date, b.date);
  const into = daysBetween(a.date, at);
  if (span <= 0) return absent('not-applicable', 'the two year-ends are not in order');
  if (into < 0 || into > span) return absent('not-applicable', 'the date is outside the two year-ends');
  return value(a.amount + ((b.amount - a.amount) * into) / span);
}
