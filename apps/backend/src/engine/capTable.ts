/**
 * The cap table: fully diluted shares, ownership, accrued dividends and liquidation preference.
 * Pure functions over `Value`. Textbook formulas; finance sign-off pending (P6).
 *
 *   Accrued dividends: simple      rate × OIP × shares × yearFrac(investment date, measurement date)
 *                      compounding (OIP × (1 + rate ÷ n)^(yearFrac × n) − OIP) × shares
 *   PIK shares         = accrued dividends ÷ OIP            (only where the dividend is paid in kind)
 *   Fully diluted (FD) = (shares + PIK) × conversion rate   for preferred and warrants; shares otherwise
 *   Current ownership  = FD ÷ Σ FD excluding unissued options and notes   (not applicable to those two)
 *   FD ownership       = FD ÷ Σ FD of every security
 *   Liquidation pref.  = shares × OIP × multiple + accrued dividends
 *
 * Every option and warrant counts gross: there is no treasury-stock method here (nor in the product's
 * contract), so strike price does not reduce FD shares. A security dated after the measurement date has
 * accrued nothing yet (a real zero), never a negative accrual.
 */
import { absent, isValue, value, type Value } from '../../../core/build/index.js';
import { isBefore, yearFrac } from './dates.js';

export type SecurityType = 'common' | 'preferred' | 'option' | 'warrant' | 'unissued-options' | 'note';

export interface DividendTerms {
  rate: number;
  /** Compounding periods per year; omit for simple interest. */
  periodsPerYear?: number;
  /** Paid in additional shares rather than cash. */
  pik: boolean;
  /** ISO date the dividend starts accruing. */
  investmentDate: string;
}

export interface SecurityInput {
  id: string;
  name: string;
  type: SecurityType;
  shares: number | null;
  /** Common shares per share on conversion. Default 1. */
  conversionRate?: number;
  originalIssuePrice?: number | null;
  /** Liquidation preference multiple of the original issue price. Default 1. */
  liquidationMultiple?: number;
  dividend?: DividendTerms;
  strike?: number | null;
}

const converts = (t: SecurityType) => t === 'preferred' || t === 'warrant';
const outstanding = (t: SecurityType) => t !== 'unissued-options' && t !== 'note';

export function accruedDividends(s: SecurityInput, measurementDate: string): Value {
  if (!s.dividend) return value(0); // no dividend terms: a real zero
  if (s.shares === null || s.originalIssuePrice == null) return absent('not-calculated', 'shares or original issue price missing');
  const d = s.dividend;
  if (isBefore(measurementDate, d.investmentDate)) return value(0); // nothing has accrued yet
  const years = yearFrac(d.investmentDate, measurementDate);
  const oip = s.originalIssuePrice;
  if (d.periodsPerYear && d.periodsPerYear > 0) {
    const n = d.periodsPerYear;
    return value((oip * (1 + d.rate / n) ** (years * n) - oip) * s.shares);
  }
  return value(d.rate * oip * s.shares * years);
}

export function pikShares(s: SecurityInput, accrued: Value): Value {
  if (!s.dividend?.pik) return value(0);
  if (!isValue(accrued)) return accrued;
  if (!s.originalIssuePrice || s.originalIssuePrice <= 0) return absent('not-applicable', 'no original issue price to convert dividends into shares');
  return value(accrued.value / s.originalIssuePrice);
}

export function fullyDiluted(s: SecurityInput, measurementDate: string): Value {
  if (s.shares === null) return absent('not-entered', 'no shares entered');
  if (!converts(s.type)) return value(s.shares);
  const pik = pikShares(s, accruedDividends(s, measurementDate));
  if (!isValue(pik)) return pik;
  return value((s.shares + pik.value) * (s.conversionRate ?? 1));
}

export function liquidationPreference(s: SecurityInput, measurementDate: string): Value {
  if (s.type !== 'preferred') return absent('not-applicable', 'only preferred stock has a liquidation preference');
  if (s.shares === null || s.originalIssuePrice == null) return absent('not-calculated', 'shares or original issue price missing');
  const accrued = accruedDividends(s, measurementDate);
  if (!isValue(accrued)) return accrued;
  return value(s.shares * s.originalIssuePrice * (s.liquidationMultiple ?? 1) + accrued.value);
}

export interface OwnershipRow {
  id: string;
  fullyDiluted: Value;
  currentOwnership: Value;
  fdOwnership: Value;
  liquidationPreference: Value;
}

export function capTable(securities: readonly SecurityInput[], measurementDate: string): { rows: OwnershipRow[]; totalFullyDiluted: Value; totalOutstanding: Value } {
  const fd = securities.map((s) => fullyDiluted(s, measurementDate));
  const sumOf = (pick: (s: SecurityInput) => boolean): Value => {
    let t = 0;
    securities.forEach((s, i) => { if (pick(s)) { const v = fd[i]!; if (!isValue(v)) t = NaN; else t += v.value; } });
    return Number.isNaN(t) ? absent('not-calculated', 'a security has no diluted shares') : value(t);
  };
  const totalAll = sumOf(() => true);
  const totalOut = sumOf((s) => outstanding(s.type));
  const share = (n: Value, d: Value): Value => {
    if (!isValue(n)) return n;
    if (!isValue(d)) return d;
    return d.value === 0 ? absent('not-applicable', 'no diluted shares') : value(n.value / d.value);
  };
  const rows = securities.map((s, i) => ({
    id: s.id,
    fullyDiluted: fd[i]!,
    currentOwnership: outstanding(s.type) ? share(fd[i]!, totalOut) : absent('not-applicable', 'not outstanding'),
    fdOwnership: share(fd[i]!, totalAll),
    liquidationPreference: liquidationPreference(s, measurementDate),
  }));
  return { rows, totalFullyDiluted: totalAll, totalOutstanding: totalOut };
}

/** A fund's ownership: its as-converted shares ÷ the diluted shares of every security. */
export function fundOwnership(fundAsConvertedShares: Value, totalFullyDiluted: Value): Value {
  if (!isValue(fundAsConvertedShares)) return fundAsConvertedShares;
  if (!isValue(totalFullyDiluted)) return totalFullyDiluted;
  return totalFullyDiluted.value === 0 ? absent('not-applicable', 'no diluted shares') : value(fundAsConvertedShares.value / totalFullyDiluted.value);
}
