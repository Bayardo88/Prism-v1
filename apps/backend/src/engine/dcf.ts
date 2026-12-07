/**
 * Discounted cash flow: WACC, a stub-period mid-year DCF, an NOL schedule and three terminal-value methods.
 * Pure functions over `Value`. Textbook formulas; finance sign-off pending (P6), so figures are illustrative.
 *
 *   WACC   = Ke × (1 − Wd) + Kd × (1 − t) × Wd
 *   EBIT   = EBITDA − (Depreciation + Amortization)
 *   FCF    = EBIT − MAX(EBIT × t, 0) + (Depreciation + Amortization) − Capex − Intangibles + (NWC_prev − NWC)
 *
 * Timing (mid-year convention with a stub):
 *   stub          = yearFrac(measurement date, first period end), actual/365
 *   cash flow k   = FCF_k, but the first period's is stub × FCF_1
 *   discount period: 1st = stub ÷ 2;  kth (k ≥ 2) = stub + k − 1.5
 *   discount factor = (1 + WACC)^−period
 *
 * Terminal value (K periods, so the end of the final year is at stub + K − 1):
 *   perpetuity growth  TV = FCF_K × (1 + g) ÷ (WACC − g), needs WACC > g; discounted with the final period's mid-year factor
 *   H-model            TV = (FCF_K × (1 + gL) + FCF_K × H × (gS − gL)) ÷ (WACC − gL), H = years ÷ 2, needs WACC > gL; same discount
 *   exit multiple      TV = metric_K × multiple; discounted from the end of the final year
 * (The mid-year convention discounts a growing perpetuity from its mid-year start, an exit multiple from year end.)
 *
 * NOL: pre-2018 balances offset 100% of positive EBIT; later balances offset at most 80% of what remains;
 * a loss adds to the later balance. The first period's EBIT used is the post-measurement share (stub × EBIT).
 * The tax saving uses the same tax rate as the cash taxes. Growth may be negative (a shrinking business is valid).
 */
import { absent, isValue, value, type Value } from '../../../core/build/index.js';
import { isBefore, yearFrac } from './dates.js';

export interface WaccInput { costOfEquity: number | null; costOfDebt: number | null; debtWeight: number | null; taxRate: number | null }

/** WACC = Ke × (1 − Wd) + Kd × (1 − t) × Wd. Every input is required; a weight outside 0..1 is not applicable. */
export function wacc(i: WaccInput): Value {
  if (i.costOfEquity === null || i.costOfDebt === null || i.debtWeight === null || i.taxRate === null) {
    return absent('not-calculated', 'an input is missing');
  }
  if (i.debtWeight < 0 || i.debtWeight > 1) return absent('not-applicable', 'the debt weight must be between 0 and 100%');
  const we = 1 - i.debtWeight;
  return value(i.costOfEquity * we + i.costOfDebt * (1 - i.taxRate) * i.debtWeight);
}

export interface DcfPeriodInput {
  /** The fiscal period end, ISO. */
  end: string;
  revenue: number | null;
  ebitda: number | null;
  depreciation: number | null;
  amortization: number | null;
  capex: number | null;
  intangibles: number | null;
  /** Net working capital at the period end (a level, not a change). */
  nwc: number | null;
}

export type TerminalInput =
  | { method: 'perpetuity'; growth: number }
  | { method: 'h-model'; longTermGrowth: number; highGrowth: number; years: number }
  | { method: 'multiple'; metric: 'revenue' | 'ebitda'; multiple: number };

export interface NolBalances { pre: number; post: number }

export interface DcfInput {
  measurementDate: string;
  taxRate: number;
  wacc: number;
  openingNwc: number | null;
  periods: readonly DcfPeriodInput[];
  nol?: NolBalances;
  terminal: TerminalInput;
}

export interface DcfPeriodResult {
  end: string;
  ebit: Value;
  fcf: Value;
  /** What is discounted: FCF, prorated by the stub in the first period. */
  cashFlow: Value;
  discountPeriod: number;
  discountFactor: number;
  presentValue: Value;
}

export interface DcfResult {
  stub: number;
  periods: DcfPeriodResult[];
  sumPresentValue: Value;
  nolPresentValue: Value;
  terminalValue: Value;
  terminalPresentValue: Value;
  enterpriseValue: Value;
  issues: string[];
}

const num = (n: number | null, what: string): { v: number } | { gap: string } => (n === null ? { gap: what } : { v: n });

export interface NolStep { applied100: number; applied80: number; saving: number; pre: number; post: number }

/** The NOL schedule over a series of EBIT figures. Balances are positive amounts. */
export function nolSchedule(ebit: readonly number[], opening: NolBalances, taxRate: number): NolStep[] {
  let { pre, post } = opening;
  return ebit.map((e) => {
    let a100 = 0;
    let a80 = 0;
    if (e <= 0) {
      post += -e;
    } else {
      a100 = Math.min(e, pre);
      a80 = Math.min(post, 0.8 * (e - a100));
      pre -= a100;
      post -= a80;
    }
    return { applied100: a100, applied80: a80, saving: (a100 + a80) * taxRate, pre, post };
  });
}

export function dcf(input: DcfInput): DcfResult {
  const issues: string[] = [];
  const empty = (reason: string): DcfResult => {
    const a = absent('not-calculated', reason);
    return { stub: 0, periods: [], sumPresentValue: a, nolPresentValue: a, terminalValue: a, terminalPresentValue: a, enterpriseValue: a, issues: [reason] };
  };
  if (input.periods.length === 0) return empty('no forecast period');
  const first = input.periods[0]!;
  if (isBefore(first.end, input.measurementDate)) return empty('the first period ends before the measurement date');
  if (!(input.wacc > -1)) return empty('WACC must be above -100%');

  const stub = yearFrac(input.measurementDate, first.end);
  const K = input.periods.length;
  const t = input.taxRate;

  let prevNwc = input.openingNwc;
  let gap: string | undefined;
  const periods: DcfPeriodResult[] = input.periods.map((p, i) => {
    const k = i + 1;
    const discountPeriod = k === 1 ? stub / 2 : stub + k - 1.5;
    const discountFactor = (1 + input.wacc) ** -discountPeriod;
    const need = [num(p.ebitda, 'EBITDA'), num(p.depreciation, 'depreciation'), num(p.amortization, 'amortization'), num(p.capex, 'capex'), num(p.intangibles, 'intangibles'), num(p.nwc, 'working capital'), num(prevNwc, 'prior working capital')];
    const missing = need.find((n) => 'gap' in n);
    prevNwc = p.nwc;
    if (missing && 'gap' in missing) {
      gap ??= `${missing.gap} is missing`;
      const a = absent('not-calculated', `${missing.gap} is missing`);
      return { end: p.end, ebit: a, fcf: a, cashFlow: a, discountPeriod, discountFactor, presentValue: a };
    }
    const [ebitda, dep, amort, capex, intang, nwc, prev] = need.map((n) => (n as { v: number }).v) as [number, number, number, number, number, number, number];
    const ebit = ebitda - (dep + amort);
    const fcf = ebit - Math.max(ebit * t, 0) + (dep + amort) - capex - intang + (prev - nwc);
    const cashFlow = k === 1 ? stub * fcf : fcf;
    return { end: p.end, ebit: value(ebit), fcf: value(fcf), cashFlow: value(cashFlow), discountPeriod, discountFactor, presentValue: value(cashFlow * discountFactor) };
  });

  if (gap) {
    const a = absent('not-calculated', gap);
    return { stub, periods, sumPresentValue: a, nolPresentValue: a, terminalValue: a, terminalPresentValue: a, enterpriseValue: a, issues: [gap] };
  }

  const sumPv = periods.reduce((s, p) => s + (p.presentValue as { value: number }).value, 0);

  // NOL: the first period's EBIT is the post-measurement share.
  let nolPv = 0;
  if (input.nol) {
    const ebits = periods.map((p, i) => (p.ebit as { value: number }).value * (i === 0 ? stub : 1));
    nolPv = nolSchedule(ebits, input.nol, t).reduce((s, step, i) => s + step.saving * periods[i]!.discountFactor, 0);
  }

  const last = periods[K - 1]!;
  const lastFcf = (last.fcf as { value: number }).value;
  const lastInput = input.periods[K - 1]!;
  const w = input.wacc;
  let tv: Value;
  let tvPv: Value;
  const term = input.terminal;
  if (term.method === 'perpetuity') {
    if (!(w > term.growth)) { tv = absent('not-applicable', 'growth must be below WACC'); tvPv = tv; issues.push('Terminal growth must be below WACC.'); }
    else { const x = (lastFcf * (1 + term.growth)) / (w - term.growth); tv = value(x); tvPv = value(x * last.discountFactor); }
  } else if (term.method === 'h-model') {
    if (!(w > term.longTermGrowth)) { tv = absent('not-applicable', 'long-term growth must be below WACC'); tvPv = tv; issues.push('Long-term growth must be below WACC.'); }
    else {
      const H = term.years / 2;
      const x = (lastFcf * (1 + term.longTermGrowth) + lastFcf * H * (term.highGrowth - term.longTermGrowth)) / (w - term.longTermGrowth);
      tv = value(x); tvPv = value(x * last.discountFactor);
    }
  } else {
    const metric = term.metric === 'revenue' ? lastInput.revenue : lastInput.ebitda;
    if (metric === null) { tv = absent('not-calculated', `${term.metric} is missing`); tvPv = tv; issues.push(`The final period has no ${term.metric}.`); }
    else {
      const x = metric * term.multiple;
      tv = value(x);
      tvPv = value(x * (1 + w) ** -(stub + K - 1));
    }
  }

  const enterpriseValue = isValue(tvPv) ? value(sumPv + nolPv + tvPv.value) : absent('not-calculated', 'the terminal value is not calculated');
  return { stub, periods, sumPresentValue: value(sumPv), nolPresentValue: value(nolPv), terminalValue: tv, terminalPresentValue: tvPv, enterpriseValue, issues };
}
