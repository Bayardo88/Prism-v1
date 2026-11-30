import { useState, type ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { DataGrid } from './DataGrid.js';
import { ColumnHeader } from './ColumnHeader.js';
import { Row } from './Row.js';
import {
  RowLabelCell, GridValueCell, InCellControl, GridColumnDivider,
} from '../grid-patterns/index.js';
import type { RowLabelType, ValueKind } from '../grid-patterns/index.js';

/**
 * **Data Entry Style** — the dense, sheet-like tables of the Valuations, Cap Table, Financials and Waterfall pages
 * (Figma *Data Entry Style*, frames 105:43667 → 107:47588). One recipe, five table shapes:
 *
 * - **Header:** `ColumnHeader tone="subtle"` — light band, secondary text, strong bottom rule (R16: never `GridColumnHeader`).
 *   A period or group boundary is the header's `mark` + `label`, not a group-header row.
 * - **Rows:** 26px compact (`size.row.compact`), no zebra. Hierarchy comes from `RowLabelCell` (`line-item`, `child`,
 *   `subtotal`, `total`, `group-header`).
 * - **Values:** right-aligned tabular figures. `calculated` = primary ink, `editable` = blue, `sourced` = green,
 *   `total` = bold on the Subtle band.
 * - **Inputs:** `InCellControl` (`select`, `date`) sits in the cell it edits, in editable blue.
 * - **Dividers:** `GridColumnDivider type="pinned"` before a pinned total column; `type="period"` for actuals | projections.
 *
 * Every table renders all of its rows (R15).
 */
const meta = {
  title: 'Data/Data Entry Style',
  tags: ['autodocs'],
  decorators: [(Story) => <div style={{ width: '100%', maxWidth: '1100px', minWidth: 0 }}><Story /></div>],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const V = 'minmax(max-content, 1fr)';

type Line = { label: string; type?: RowLabelType; kind?: ValueKind; values: (string | undefined)[] };

function lines(rows: Line[], columns: number): ReactNode {
  return rows.map((r) => {
    const total = r.type === 'total' || r.type === 'subtotal';
    return (
      <Row key={r.label} aria-label={r.label} type={total ? 'total' : undefined}>
        <RowLabelCell type={r.type}>{r.label}</RowLabelCell>
        {Array.from({ length: columns }, (_, i) => (
          <GridValueCell key={i} kind={total ? 'total' : (r.kind ?? 'calculated')}>{r.values[i]}</GridValueCell>
        ))}
      </Row>
    );
  });
}

/** Valuation Summary: approaches roll into scenario values. Editable weights are blue; totals are bold on the Subtle band. */
export const ValuationSummary: Story = {
  render: () => (
    <DataGrid
      entry
      label="Valuation summary"
      columns={['minmax(max-content, 2fr)', V, V, V]}
      head={
        <>
          <ColumnHeader tone="subtle">Valuation Summary</ColumnHeader>
          <ColumnHeader tone="subtle" numeric>Enterprise Value</ColumnHeader>
          <ColumnHeader tone="subtle" numeric>Equity Value</ColumnHeader>
          <ColumnHeader tone="subtle" numeric>OPM</ColumnHeader>
        </>
      }
    >
      <Row aria-label="Valuation Approach"><RowLabelCell type="group-header" span={4}>Valuation Approach</RowLabelCell></Row>
      {lines([
        { label: 'Public Comps', type: 'child', values: ['$19,054', '$23,554'] },
        { label: 'Specified Share Values', type: 'child', values: ['$478,815', '$483,315'] },
        { label: 'Backsolve', type: 'child', values: ['$28,887,523', '$28,892,023'] },
      ], 3)}
      {lines([
        { label: 'Scenario Equity Value', type: 'total', values: [undefined, undefined, '$23,554'] },
        { label: 'Weighted Equity Value', type: 'total', values: [undefined, undefined, '$23,554'] },
        { label: 'Debt', type: 'child', values: [undefined, undefined, '$0'] },
        { label: 'Cash', type: 'child', values: [undefined, undefined, '$4,500'] },
        { label: 'Weighted Enterprise Value', type: 'total', values: [undefined, undefined, '$19,054'] },
      ], 3)}
    </DataGrid>
  ),
};

/** Public Comps: a `mark` rule over each multiple column, sourced multiples in blue, and a pinned divider before them. */
export const PublicComps: Story = {
  render: () => {
    const comps = [
      ['Alphabet Inc.', 'NasdaqGS:GOOGL', '$373.01', '10.7x', '28.0x'],
      ['Agilent Technologies, Inc.', 'NYSE:A', '$127.90', '5.3x', '18.8x'],
      ['Bio-Techne Corporation', 'NasdaqGS:TECH', '$55.97', '7.3x', '24.2x'],
      ['SofTech, Inc.', 'OTCPK:SOFT', '$0.00', undefined, undefined],
    ];
    return (
      <DataGrid
        entry
        label="Public comps"
        columns={['minmax(max-content, 2fr)', V, V, 'auto', V, V]}
        head={
          <>
            <ColumnHeader tone="subtle">Public Comps</ColumnHeader>
            <ColumnHeader tone="subtle" numeric>Ticker Symbol</ColumnHeader>
            <ColumnHeader tone="subtle" numeric>Stock Price</ColumnHeader>
            <GridColumnDivider type="pinned" />
            <ColumnHeader tone="subtle" numeric mark>LTM Revenue</ColumnHeader>
            <ColumnHeader tone="subtle" numeric mark>LTM EBITDA</ColumnHeader>
          </>
        }
      >
        {comps.map(([name, ticker, price, rev, ebitda]) => (
          <Row key={name} aria-label={name}>
            <RowLabelCell>{name}</RowLabelCell>
            <GridValueCell>{ticker}</GridValueCell>
            <GridValueCell>{price}</GridValueCell>
            <GridColumnDivider type="pinned" />
            <GridValueCell kind="editable">{rev ?? '-'}</GridValueCell>
            <GridValueCell kind="editable">{ebitda ?? '-'}</GridValueCell>
          </Row>
        ))}
        {([
          { label: 'Median', a: '7.31x', b: '24.17x', kind: 'calculated' },
          { label: 'Mean', a: '7.75x', b: '23.66x', kind: 'calculated' },
          { label: 'Specified Multiple', a: '2.00x', b: '2.00x', kind: 'editable' },
        ] as const).map(({ label, a, b, kind }) => (
          <Row key={label} aria-label={label}>
            <RowLabelCell>{label}</RowLabelCell>
            <GridValueCell /><GridValueCell />
            <GridColumnDivider type="pinned" />
            <GridValueCell kind={kind}>{a}</GridValueCell>
            <GridValueCell kind={kind}>{b}</GridValueCell>
          </Row>
        ))}
        <Row aria-label="Enterprise Value" type="total">
          <RowLabelCell type="total">Enterprise Value</RowLabelCell>
          <GridValueCell kind="total" />
          <GridValueCell kind="total" />
          <GridColumnDivider type="pinned" />
          <GridValueCell kind="total">$15,493</GridValueCell>
          <GridValueCell kind="total">$48,022</GridValueCell>
        </Row>
      </DataGrid>
    );
  },
};

/** Cash Flow Ledger: the trailing blank row is the entry row — date and selects are `InCellControl`s. */
export const CashFlowLedger: Story = {
  render: function Render() {
    const [type, setType] = useState<string | undefined>('Investment');
    return (
      <DataGrid
        entry
        label="Cash flow ledger"
        columns={[V, V, V, V, V]}
        head={
          <>
            <ColumnHeader tone="subtle" input icon>Date of Transaction</ColumnHeader>
            <ColumnHeader tone="subtle" numeric>Amount</ColumnHeader>
            <ColumnHeader tone="subtle" numeric>Description</ColumnHeader>
            <ColumnHeader tone="subtle" numeric>Type</ColumnHeader>
            <ColumnHeader tone="subtle" numeric>Owner</ColumnHeader>
          </>
        }
      >
        {[
          ['11/30/2023', '$2,043,434.00', 'INVESTMENT', 'Investment', 'Found V12'],
          ['12/01/2024', '$6,555.00', 'INVESTMENT', 'Investment', 'Found V12'],
          ['11/11/2025', '$3,434.00', 'REALIZED_PROCEEDS', 'Proceeds', 'Found V12'],
        ].map((r) => (
          <Row key={r[0]} aria-label={`Transaction ${r[0]}`}>
            {r.map((c, i) => <GridValueCell key={i}>{c}</GridValueCell>)}
          </Row>
        ))}
        <Row aria-label="New transaction" type="input">
          <InCellControl type="date" label="Date of transaction">Select Date</InCellControl>
          <GridValueCell kind="editable">$0.00</GridValueCell>
          <GridValueCell />
          <InCellControl type="select" label="Type" onClick={() => setType(type === 'Investment' ? 'Proceeds' : 'Investment')}>{type}</InCellControl>
          <InCellControl type="select" label="Owner" />
        </Row>
      </DataGrid>
    );
  },
};

/** Income Statement: the period boundary is a `period` divider; LTM / NTM carry `mark` + `label` and follow the last projection directly. */
export const IncomeStatement: Story = {
  render: () => (
    <DataGrid
      entry
      label="Income statement"
      columns={['minmax(max-content, 2fr)', V, V, V, 'auto', V, V]}
      head={
        <>
          <ColumnHeader tone="subtle">Income Statement</ColumnHeader>
          <ColumnHeader tone="subtle" numeric>FY 2022</ColumnHeader>
          <ColumnHeader tone="subtle" numeric>FY 2023</ColumnHeader>
          <ColumnHeader tone="subtle" numeric>FY 2024</ColumnHeader>
          <GridColumnDivider type="period" />
          <ColumnHeader tone="subtle" numeric mark label="LTM">12/31/2024</ColumnHeader>
          <ColumnHeader tone="subtle" numeric mark label="NTM">12/31/2025</ColumnHeader>
        </>
      }
    >
      {[
        { label: 'Total Revenue', kind: 'sourced' as const, v: '$22,118' },
        { label: 'Total Cost of Sales', kind: 'sourced' as const, v: '$3,078' },
        { label: 'Gross Profit', type: 'child' as const, v: '$19,041' },
        { label: 'Operating Expenses', kind: 'sourced' as const, v: '$6,301' },
      ].map((r) => (
        <Row key={r.label} aria-label={r.label}>
          <RowLabelCell type={r.type}>{r.label}</RowLabelCell>
          <GridValueCell /><GridValueCell /><GridValueCell kind={r.kind}>{r.v}</GridValueCell>
          <GridColumnDivider type="period" />
          <GridValueCell kind={r.kind}>{r.v}</GridValueCell><GridValueCell />
        </Row>
      ))}
      <Row aria-label="EBITDA" type="total">
        <RowLabelCell type="total">EBITDA</RowLabelCell>
        <GridValueCell kind="total" /><GridValueCell kind="total" /><GridValueCell kind="total">$12,739</GridValueCell>
        <GridColumnDivider type="period" />
        <GridValueCell kind="total">$12,739</GridValueCell><GridValueCell kind="total" />
      </Row>
    </DataGrid>
  ),
};

/** Cap Table: one column per security, selects and dates in the header rows of the table, ownership totals pinned right. */
export const CapTable: Story = {
  render: () => (
    <DataGrid
      entry
      label="Cap table"
      columns={['minmax(max-content, 2fr)', V, V, 'auto', V]}
      head={
        <>
          <ColumnHeader tone="subtle">Security Name</ColumnHeader>
          <ColumnHeader tone="subtle" numeric>Common</ColumnHeader>
          <ColumnHeader tone="subtle" numeric>Series A</ColumnHeader>
          <GridColumnDivider type="pinned" />
          <ColumnHeader tone="subtle" numeric>Total</ColumnHeader>
        </>
      }
    >
      <Row aria-label="Investment Date" type="input">
        <RowLabelCell>Investment Date</RowLabelCell>
        <GridValueCell />
        <InCellControl type="date" label="Investment date">08/07/2017</InCellControl>
        <GridColumnDivider type="pinned" />
        <GridValueCell />
      </Row>
      <Row aria-label="Security Type" type="input">
        <RowLabelCell>Security Type</RowLabelCell>
        <InCellControl type="select" label="Security type">Common Stock</InCellControl>
        <InCellControl type="select" label="Security type">Preferred Stock</InCellControl>
        <GridColumnDivider type="pinned" />
        <GridValueCell />
      </Row>
      <Row aria-label="Shares Outstanding" type="input">
        <RowLabelCell>Shares Outstanding</RowLabelCell>
        <GridValueCell kind="editable">88,888,888</GridValueCell>
        <GridValueCell kind="editable">1,112,233</GridValueCell>
        <GridColumnDivider type="pinned" />
        <GridValueCell>90,001,121</GridValueCell>
      </Row>
      <Row aria-label="Current Ownership" type="total">
        <RowLabelCell type="total">Current Ownership</RowLabelCell>
        <GridValueCell kind="total">98.8%</GridValueCell>
        <GridValueCell kind="total">1.2%</GridValueCell>
        <GridColumnDivider type="pinned" />
        <GridValueCell kind="total">100.0%</GridValueCell>
      </Row>
    </DataGrid>
  ),
};
