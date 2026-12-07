# Engine notes

The formulas in `apps/backend/src/engine` and the rules around them. **Textbook formulas; finance sign-off is still pending (P6), so every figure is illustrative.**

Conventions: a figure is a `Value` (a number or an explained absence); amounts are full currency units; percentages,
weights and probabilities are fractions; dates are ISO and day counts are actual/365, signed.

## Formulas

| Module | Rule |
|---|---|
| `financials` | Gross profit = revenue − cost of sales; EBITDA = gross profit − operating expenses; EBIT = EBITDA − (depreciation + amortization); pretax = EBIT − (interest + other); net = pretax − taxes. Margin = X ÷ revenue. Growth = current ÷ previous − 1. A trailing-twelve-month comparable is interpolated linearly by days between two year-ends |
| `comps` | Multiple = EV ÷ metric. Percentiles: inclusive linear (rank = p ÷ 100 × (n − 1)). Applied EV = metric × selected multiple. Weighted EV = Σ weight × EV |
| `approachValue` | Comparable approaches: subject metric × selected multiple. DCF: the DCF value. External, SSV and backsolve: the entered value |
| `dcf` | WACC = Ke × (1 − Wd) + Kd × (1 − t) × Wd. FCF = EBIT − max(EBIT × t, 0) + D&A − capex − intangibles + (NWC prior − NWC). Stub = yearFrac(measurement date, first period end). First cash flow = stub × FCF. Discount periods: stub ÷ 2, then stub + k − 1.5. Terminal value: perpetuity growth or H-model (discounted with the last mid-year factor, need WACC above growth), or an exit multiple (discounted from the end of the final year). NOL: pre-2018 balances offset 100% of positive EBIT, later balances up to 80% of the rest, a loss adds to the later balance; the first period uses the post-measurement share of EBIT |
| `summary` | Equity = EV − debt + cash. Scenario equity = Σ equity × approach weight in that scenario. Weighted equity = Σ scenario equity × probability. Weighted EV = weighted equity + debt − cash |
| `capTable` | Accrued dividends (simple or compounding), PIK shares = accrued ÷ OIP, FD = (shares + PIK) × conversion for preferred and warrants, current ownership = FD ÷ Σ FD excluding unissued options and notes, FD ownership = FD ÷ Σ FD of all, liquidation preference = shares × OIP × multiple + accrued dividends |
| `waterfall` | Preferences by seniority (equal ranks pro rata); the rest per share to common, converted preferred, exercised options and participating preferred (capped ones leave the pool at their cap). Conversion and exercise are found by iterating. Payouts add up to the equity value |
| `opm` | Black-Scholes call; each breakpoint tranche is worth Call(from) − Call(to), shared by participation; the tranches add up to the equity value |
| `returns` | MOIC = value ÷ invested; XIRR by bisection on actual/365 |
| `sensitivity` | Lower = mid × (1 − p), upper = mid × (1 + p), 0 < p < 1 |

## Deliberate rules

| Rule | Why |
|---|---|
| A divide-by-zero is `not-applicable`; a missing input is `not-calculated` or `not-entered`. Never 0 | Empty is not zero (P5): a 0 would read as a real result |
| Weights are compared with a tolerance of 1e-6 | Floating-point addition must not reject 20% + 70% + 10% |
| A scenario probability is always applied, even for a single scenario; off-total is reported and the figure is `not-calculated` | One rule for one scenario and many |
| Negative terminal growth is valid; only growth at or above WACC is `not-applicable` | A shrinking business is a real case |
| The DCF stub follows the real period end | Any fiscal year end works, not only December |
| NOL savings use the same tax rate as the cash taxes, and the first period uses the post-measurement share of EBIT | One tax rate; no benefit before the measurement date |
| A total comps weight of 0 is `not-calculated` | Nothing selected is not an enterprise value of 0 |
| Mean, median and percentiles of no data are `not-calculated` | No data is not 0 |
| Year fractions are signed; a security dated after the measurement date has accrued a real zero | Reversing the dates must not create an accrual |
| Growth over a zero base is `not-applicable`; a fall to zero is −100% | The first has no answer, the second does |
| MOIC is always value ÷ invested over the same set of holdings | Ratios are never summed |
| One reporting currency per company; conversion between currencies is a display choice (P1) | The FX source is an open question |

## Not modelled

- Treasury-stock method: options and warrants count gross, so strike price does not reduce diluted shares.
- Valuation status locks: publishing or finalising does not freeze inputs (domain-logic §8, §12, `VERIFY`).
- Cross-currency conversion inside the engine (the FX source is an open question, P1).
- Backsolve calibration as a calculation: a backsolve approach carries an entered value as a calibrated, weightless reference.
