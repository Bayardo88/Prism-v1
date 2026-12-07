import { describe, expect, it } from 'vitest';
import { absent, value, type WaterfallDto } from '../../domain/index.js';
import { inMillions, scenarioFromBackend } from './backendScenario.js';
import type { ScenarioColumn } from './ScenarioGrid.js';

const dto = (o: Partial<WaterfallDto> = {}): WaterfallDto => ({
  company: { id: 'c', name: 'C', currency: 'USD' }, asOf: '2026-06-30', equity: value(153_100_000), equitySource: 'valuation',
  enterpriseValue: value(165_100_000), cash: value(8_000_000), debt: value(20_000_000), firmProceeds: value(42_000_000),
  payouts: [], commonPerShare: value(1), converted: [], exercised: [], returns: [], ...o,
});
const col = (o: Partial<ScenarioColumn> = {}): ScenarioColumn => ({
  key: 'input', currency: 'USD', symbol: '$', editable: true, exitDate: '09/22/2026', fxRate: 1,
  exitEnterpriseValue: 0, cash: 0, debt: 0, exitEquityValue: 0, firmProceeds: 0, ...o,
});

describe('inMillions', () => {
  it('restates a full-unit amount in millions: 153,100,000 is 153.1', () => expect(inMillions(value(153_100_000))).toBe(153.1));
  it('keeps a real zero as 0', () => expect(inMillions(value(0))).toBe(0));
  it('returns the reason for an absent value, never a 0', () => {
    expect(inMillions(absent('not-calculated'))).toBe('not-calculated');
    expect(inMillions(absent('draft'))).toBe('draft');
  });
});

describe('scenarioFromBackend', () => {
  it('fills the sheet from the engine\'s figures and leaves the layout alone', () => {
    const [c] = scenarioFromBackend([col({ company: 'Cohesity', capTable: 'Primary Captable' })], dto());
    expect(c).toMatchObject({ exitEnterpriseValue: 165.1, cash: 8, debt: 20, exitEquityValue: 153.1, firmProceeds: 42, company: 'Cohesity', capTable: 'Primary Captable', key: 'input' });
  });
  it('a company reporting in another currency: its own column is scaled by 1 ÷ the display rate, the display column is not', () => {
    // 1 NIO → 0.02 EUR: 165.1 million of value is 165.1 ÷ 0.02 = 8,255 in the company's own column
    const cols = scenarioFromBackend([col({ currency: 'NIO', symbol: 'NIO ' }), col({ key: 'display', currency: 'EUR', symbol: '€', editable: false, fxRate: 0.02 })], dto());
    expect(cols[0]!.exitEnterpriseValue).toBeCloseTo(8255, 9);
    expect(cols[1]!.exitEnterpriseValue).toBeCloseTo(165.1, 9);
  });
  it('a company with no valuation shows the reason on every derived row, not zeros', () => {
    const none = absent('not-calculated');
    const [c] = scenarioFromBackend([col()], dto({ equity: none, enterpriseValue: none, firmProceeds: none }));
    expect(c).toMatchObject({ exitEnterpriseValue: 'not-calculated', exitEquityValue: 'not-calculated', firmProceeds: 'not-calculated' });
    expect(c!.cash).toBe(8); // cash and debt are inputs, still known
  });
});
