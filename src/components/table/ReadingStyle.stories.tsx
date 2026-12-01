import type { Meta, StoryObj } from '@storybook/react-vite';
import { DataGrid } from './DataGrid.js';
import { ColumnHeader } from './ColumnHeader.js';
import { Row } from './Row.js';
import { RowHeader } from './RowHeader.js';
import { RowLabelCell, GridValueCell } from '../grid-patterns/index.js';

/**
 * **Reading Data Style** — the read-only twin of Data Entry Style (Figma *reading data styles* page, frames 62:37467 → 64:41883).
 * Same compact geometry (40px header, 26px rows, 12px Light text, 4 / 8 padding) in a reading palette:
 *
 * - **Header:** `Background/On Brand` navy with `Text/On Brand Subtle` Heading/XS bold labels, 8px top corners, labels left-aligned over right-aligned values.
 * - **Rows:** Subtle zebra across the whole row, no rules, `Text/Secondary` values, `Text/Disabled` "—" for an empty value.
 * - **Group rows** (Summary Holdings): one Stroke/Grid Rule band with an uppercase Overline label in white; child labels are 10px Regular and totals are 10px Semi Bold.
 *
 * Use `<DataGrid reading>` for the lists a user reads: Intelligence (Summaries, Schedule of Investments, Daily NAV), Firm Valuations,
 * Summary Holdings and the Valuations overview. Anything the user edits as a sheet is `entry` (Data Entry Style).
 */
const meta = {
  title: 'Data/Reading Style',
  tags: ['autodocs'],
  decorators: [(Story) => <div style={{ width: '100%', maxWidth: '1100px', minWidth: 0 }}><Story /></div>],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const DASH = '—';

/** Intelligence › Summaries: pinned row header, right-aligned values, "—" where a value does not exist. */
export const PortfolioSummary: Story = {
  render: () => {
    const rows = [
      ['PC Laptops', 'Spatical Fund I', '04/11/2019', '19.6%', '06/30/2025', DASH, '$5,850,000', 'DRAFT'],
      ['PIK', 'Spatical Fund III', '05/01/2022', '7.3%', '03/31/2026', DASH, '$21,800,000', 'DRAFT'],
      ['Euros Financials', 'VIP Fund', '04/15/2020', '9.6%', '06/30/2026', DASH, '$9,650,000', 'DRAFT'],
      ['Fund Owns Preferred Notes', 'VIP Fund', '07/02/2020', '5.2%', '06/30/2025', '$0', '$11,600,000', '$28,880,000'],
    ];
    return (
      <DataGrid
        reading
        label="Firm portfolio summary"
        head={
          <>
            <ColumnHeader grow={2}>Firm Portfolio Summary</ColumnHeader>
            <ColumnHeader numeric>All Funds</ColumnHeader>
            <ColumnHeader numeric>Initial Investment</ColumnHeader>
            <ColumnHeader numeric>Fully Diluted Ownership</ColumnHeader>
            <ColumnHeader numeric>Valuation Date</ColumnHeader>
            <ColumnHeader numeric>Realized Value</ColumnHeader>
            <ColumnHeader numeric>Invested Capital</ColumnHeader>
            <ColumnHeader numeric>Total Value</ColumnHeader>
          </>
        }
      >
        {rows.map(([name, ...cells], i) => (
          <Row key={name} zebra={i % 2 === 1} aria-label={name}>
            <RowHeader>{name}</RowHeader>
            {cells.map((c, j) => <GridValueCell key={j} state={c === DASH ? 'not-applicable' : 'default'}>{c === DASH ? DASH : c}</GridValueCell>)}
          </Row>
        ))}
      </DataGrid>
    );
  },
};

/** Summary Holdings: a group row is one grey band, child labels are 10px Regular, totals are 10px Semi Bold. */
export const SummaryHoldings: Story = {
  render: () => (
    <DataGrid
      reading
      label="Summary holdings"
      columns={['minmax(max-content, 2fr)', 'minmax(max-content, 1fr)', 'minmax(max-content, 1fr)', 'minmax(max-content, 1fr)']}
      head={
        <>
          <ColumnHeader>Type of Security</ColumnHeader>
          <ColumnHeader numeric>Investment Date</ColumnHeader>
          <ColumnHeader numeric>Invested Capital</ColumnHeader>
          <ColumnHeader numeric>Shares</ColumnHeader>
        </>
      }
    >
      <Row aria-label="VIP Fund"><RowLabelCell type="group-header" span={4}>VIP Fund</RowLabelCell></Row>
      <Row aria-label="Holding Co. Holding Common">
        <RowLabelCell type="child">Holding Co. Holding Common</RowLabelCell>
        <GridValueCell>08/07/2023</GridValueCell><GridValueCell>$23,433</GridValueCell><GridValueCell>12,343</GridValueCell>
      </Row>
      <Row aria-label="Series A" zebra>
        <RowLabelCell type="child">Series A</RowLabelCell>
        <GridValueCell>08/07/2023</GridValueCell><GridValueCell>$12,334</GridValueCell><GridValueCell>12,332</GridValueCell>
      </Row>
      <Row aria-label="Fund Total">
        <RowLabelCell type="subtotal">Fund Total</RowLabelCell>
        <GridValueCell /><GridValueCell>$35,767</GridValueCell><GridValueCell>24,675</GridValueCell>
      </Row>
      <Row aria-label="Firm Total" zebra type="total">
        <RowLabelCell type="total">Firm Total</RowLabelCell>
        <GridValueCell kind="total" /><GridValueCell kind="total">$35,767</GridValueCell><GridValueCell kind="total">24,675</GridValueCell>
      </Row>
    </DataGrid>
  ),
};
