/**
 * Hand-set records for the two companies the Figma frames and the acceptance cases name.
 *  - ABC Co is a frame that deliberately shows "Not calculated" for its valuation headline (P5): it keeps no valuation.
 *  - Cohesity is the worked example (docs/backend/seam-inventory.md §3): two approaches on forward revenue of
 *    16,000,000, debt 20,000,000 and cash 8,000,000, one Waterfall scenario at 100%, so that
 *      GPC EV 16,000,000 × 10.5 = 168,000,000        M&A EV 16,000,000 × 10.046875 = 160,750,000
 *      weighted equity 0.6 × 156,000,000 + 0.4 × 148,750,000 = 153,100,000 = the company record's equity value.
 */
import type { CompanyData } from './generate.js';
import { hash, rng } from './rng.js';

export function curate(id: string, data: CompanyData): CompanyData {
  if (id === 'abc-co') return { ...data, valuation: undefined };
  if (id !== 'cohesity' || !data.valuation) return data;

  const NTM_REVENUE = 16_000_000;
  const ntm = data.periods.find((p) => p.kind === 'NTM')!;
  const factor = NTM_REVENUE / (ntm.revenue as number);
  for (const k of ['revenue', 'cost_of_sales', 'operating_expenses', 'depreciation', 'amortization', 'interest', 'taxes', 'capex', 'intangibles', 'nwc', 'cash', 'debt']) {
    ntm[k] = Math.round(((ntm[k] as number) * factor) * 100) / 100;
  }
  ntm.revenue = NTM_REVENUE;
  const ltm = data.periods.find((p) => p.kind === 'LTM')!;
  ltm.debt = 20_000_000;
  ltm.cash = 8_000_000;

  const v = data.valuation;
  const blank = {
    calibrated: 0, entered_ev: null, cost_of_equity: null, cost_of_debt: null, debt_weight: null, tax_rate: null,
    terminal_method: null, terminal_growth: null, terminal_multiple: null, nol_pre: null, nol_post: null,
  };
  const approaches = [
    { id: 'cohesity-gpc', valuation_id: v.row.id as string, type: 'gpc', name: 'Guideline Public Companies', position: 0, metric: 'ntm-revenue', selection: 'specified', specified_multiple: 10.5, ...blank },
    { id: 'cohesity-ma', valuation_id: v.row.id as string, type: 'ma-comps', name: 'M&A Comps', position: 1, metric: 'ntm-revenue', selection: 'specified', specified_multiple: 10.046875, ...blank },
  ];
  // Peer sets around the multiple each approach applies, so the screens show real comparable rows.
  const r = rng(hash('cohesity-comps'));
  const peerNames = ['Apex Systems', 'Northwind Labs', 'Helio Group', 'Vertex Holdings', 'Quanta Technologies', 'Lumen Systems', 'Cobalt Labs'];
  const peers = (approachId: string, base: number) => peerNames.map((name, i) => {
    const revenue = Math.round(r.between(5e7, 2e9));
    return { id: `${approachId}-c${i + 1}`, approach_id: approachId, name, ev: Math.round(revenue * base * r.between(0.8, 1.2)), revenue, ebitda: Math.round(revenue * r.between(-0.05, 0.3)), enabled: 1, position: i };
  });
  const comps = [...peers('cohesity-gpc', 10.5), ...peers('cohesity-ma', 10.046875)];
  const scenarios = [{ id: 'cohesity-scn-1', valuation_id: v.row.id as string, method: 'Waterfall', probability: 1, position: 0 }];
  const weights = [
    { scenario_id: 'cohesity-scn-1', approach_id: 'cohesity-gpc', weight: 0.6 },
    { scenario_id: 'cohesity-scn-1', approach_id: 'cohesity-ma', weight: 0.4 },
  ];
  return {
    ...data,
    valuation: { row: { ...v.row, debt: 20_000_000, cash: 8_000_000 }, approaches, comps, scenarios, weights },
  };
}
