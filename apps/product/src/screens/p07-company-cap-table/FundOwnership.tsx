/**
 * Fund Ownership — what each fund holds in each security of the company:
 * entity, fund, investment date, capital, shares and the derived preference
 * and proceeds. Filtered by fund and by security. Positions come from the
 * company record (`positionsFor`).
 *
 * States: default · new-column ("Add Fund Ownership" appends a blank position).
 */
import { Fragment, useCallback, useState, type ReactNode } from 'react';
import {
  Banner, Button, Chip, Text, ContextMenu, DataGrid, GridColumnDivider, ColumnHeader, GridValueCell, Icon, InCellControl,
  MenuItem, Row, RowLabelCell, SelectMenu, SelectMenuOption, SplitButton, color, icons, space, type ValueKind,
} from '@scalar/design-system';
import type { ScreenProps } from '../../types.js';
import { companyById, num, usd, type Company } from '../../data/fixtures.js';
import { CapTableLayout } from './CapTableLayout.js';
import { Anchor, pinnedTracks } from './Anchor.js';
import {
  entitiesFor, fundNameOf, fundsFor, positionSecuritiesFor, positionsFor, securitiesFor, type Position,
} from './data.js';
import { useValuationContext } from '../../domain/context.js';
import { useEditor } from '../../domain/useEditor.js';
import { parseNumber, transactionDateIssue } from '../../domain/validation.js';
import { fullyDiluted, shareOf, sum } from '../../domain/illustrative-calcs.js';
import { usFromIso } from '../../domain/model.js';
import { ABSENCE_LABEL } from '../../domain/display.js';
import { EditCell } from '../../shell/EditCell.js';
import { useMoney } from '../../shell/displayUnit.js';

const blank = (company: Company): Position => ({
  id: `new-${Math.random().toString(36).slice(2, 7)}`, security: '', entity: company.name,
  investedCapital: 0, shares: 0, sharesAsConverted: 0, initialLiquidationPreference: 0,
});
const initial = (state: string, company: Company) =>
  (state === 'new-column' ? [...positionsFor(company), blank(company)] : positionsFor(company));
type Field = 'security' | 'entity' | 'fund';
const NOT_ENTERED = ABSENCE_LABEL['not-entered'];
const NOT_CALCULATED = ABSENCE_LABEL['not-calculated'];
const num1 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function FilterBand({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        display: 'flex', gap: space.s, flexWrap: 'wrap', padding: space.s,
        background: color.bg.surface, border: `1px solid ${color.stroke.divider}`,
      }}
    >
      {children}
    </div>
  );
}

export function FundOwnership({ state, params }: ScreenProps) {
  const company = companyById(params.companyId);
  const ctx = useValuationContext(company);
  const measurementIso = ctx.measurement.date;
  // P7: a transaction cannot be dated after the measurement it is entered for (DOC).
  const validate = useCallback((ps: Position[]) => ps.flatMap((p) => {
    const issue = transactionDateIssue(p.investmentDate, measurementIso);
    return issue ? [{ label: `${p.security || 'New position'} · Investment Date: ${issue}` }] : [];
  }), [measurementIso]);
  const ed = useEditor(() => initial(state, company), { validate, readOnly: ctx.readOnly });
  const positions = ed.data;
  const setPositions = ed.update;
  const [menu, setMenu] = useState<{ id: string; field: Field } | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const dateError = (p: Position) => (ed.showErrors ? transactionDateIssue(p.investmentDate, measurementIso) : null);
  const setField = (id: string, patch: Partial<Position>) => setPositions((cur) => cur.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const options: Record<Field, string[]> = {
    security: positionSecuritiesFor(company), entity: entitiesFor(company), fund: fundsFor(company),
  };
  // Illustrative prototype maths (P6), against the Cap Table version this ownership is paired with.
  const companyFd = sum(securitiesFor(company, ctx.capTable.scenario), fullyDiluted);
  const fdPct = (shares: number) => `${shareOf(shares, companyFd).toFixed(1)}%`;

  const add = () => {
    setAddMenuOpen(false);
    if (!positions.some((p) => !p.security)) setPositions((cur) => [...cur, blank(company)]);
  };
  const choose = (id: string, field: Field, value: string) => {
    setField(id, { [field]: value });
    setMenu(null);
  };

  const total = (f: (p: Position) => number) => sum(positions, f);
  const v = (kind: ValueKind, value?: ReactNode) => <GridValueCell kind={kind}>{value}</GridValueCell>;
  // Money follows the Currency Selector. Edits commit recorded figures, so money cells are read-only while rescaled.
  const money = useMoney();
  const amt = (n: number) => money.amount(usd.format(n));

  const optionsMenu = (p: Position, field: Field, label: string) => (menu?.id === p.id && menu.field === field) && (
    <SelectMenu label={label}>
      {options[field].map((o) => (
        <SelectMenuOption key={o} selected={o === p[field]} onSelect={() => choose(p.id, field, o)}>{o}</SelectMenuOption>
      ))}
    </SelectMenu>
  );
  // A new position is outlined (focus ring) until its security, fund, date, capital and shares are all in.
  const isNewPosition = (p: Position) => p.id.startsWith('new-');
  const filledIn = (p: Position) => !!p.security && !!p.fund && !!p.investmentDate && !transactionDateIssue(p.investmentDate, measurementIso) && p.investedCapital > 0 && p.shares > 0;
  // The new column's header is a regular ColumnHeader holding the security picker (never a white cell).
  const securityHeader = (p: Position) => {
    const open = menu?.id === p.id && menu.field === 'security';
    return (
      <Anchor menu={optionsMenu(p, 'security', 'Security')}>
        <Button
          variant="tertiary"
          size="xs"
          trailingIcon={<Icon size="xs" tone="inherit"><icons.KeyboardArrowDown /></Icon>}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setMenu(open ? null : { id: p.id, field: 'security' })}
        >
          Select security
        </Button>
      </Anchor>
    );
  };
  const picker = (p: Position, field: Field, label: string) => {
    const open = menu?.id === p.id && menu.field === field;
    return (
      <Anchor
        menu={open && (
          <SelectMenu label={label}>
            {options[field].map((o) => (
              <SelectMenuOption key={o} selected={o === p[field]} onSelect={() => choose(p.id, field, o)}>{o}</SelectMenuOption>
            ))}
          </SelectMenu>
        )}
      >
        <InCellControl type="select" label={label} open={open} missing={isNewPosition(p) && !p[field]} onClick={() => setMenu(open ? null : { id: p.id, field })}>
          {p[field] || undefined}
        </InCellControl>
      </Anchor>
    );
  };

  let stripe = 0;
  const row = (label: string, cell: (p: Position) => ReactNode, total: ReactNode) => {
    stripe += 1;
    return (
      <Row key={label} zebra={stripe % 2 === 0} aria-label={label}>
        <RowLabelCell>{label}</RowLabelCell>
        {positions.map((p) => <Fragment key={p.id}>{cell(p)}</Fragment>)}
        <GridColumnDivider type="pinned" />
        {total}
      </Row>
    );
  };

  return (
    <CapTableLayout
      company={company}
      page="fund-ownership"
      currency
      onSave={ed.save}
      saveState={ed.saveState}
      overlay={ed.guard.dialog}
      action={
        // Sits in the Tertiary Menu between Filter and Save, so the menu opens downward.
        <SplitButton
          variant="secondary"
          size="xs"
          leadingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>}
          menuLabel="More ways to add fund ownership"
          onClick={add}
          menuOpen={addMenuOpen}
          onMenuToggle={() => setAddMenuOpen((o) => !o)}
          menu={addMenuOpen && (
            <ContextMenu label="Add fund ownership">
              <MenuItem onClick={add}>Add fund ownership column</MenuItem>
            </ContextMenu>
          )}
        >
          Add Fund Ownership
        </SplitButton>
      }
    >
      {ed.showErrors && (
        <Banner tone="negative" title="To save, correct the highlighted dates. A transaction cannot be dated after the measurement date." issues={ed.issues} />
      )}
      {/* P4: Fund Ownership versions are paired 1:1 with Cap Table versions (DOC). */}
      <Text step="s" tone="secondary">
        {`${ctx.ownership.name} · paired with ${ctx.capTable.name} · measurement ${usFromIso(measurementIso)}`}
      </Text>
      <FilterBand><Chip styleVariant="info" size="l">{fundNameOf(company)}</Chip></FilterBand>
      <FilterBand>
        {options.security.map((s) => <Chip key={s} styleVariant="info" size="l">{s}</Chip>)}
      </FilterBand>

      <DataGrid entry
        label="Fund ownership"
        columns={pinnedTracks(positions.length)}
        style={{ width: `${Math.min(100, 24 + 13 * (positions.length + 1))}%`, overflow: 'visible' }}
        head={
          <>
            <ColumnHeader tone="subtle">{''}</ColumnHeader>
            {positions.map((p) => (
              <ColumnHeader tone="subtle" key={p.id} numeric pending={isNewPosition(p) && !filledIn(p)}>
                {p.security || securityHeader(p)}
              </ColumnHeader>
            ))}
            <GridColumnDivider type="pinned" />
            <ColumnHeader tone="subtle" numeric>Total</ColumnHeader>
          </>
        }
      >
        {row('Security ID', () => v('calculated'), v('calculated'))}
        {row('Entity', (p) => picker(p, 'entity', 'Entity'), v('calculated'))}
        {row('Fund (or Entity)', (p) => picker(p, 'fund', 'Fund or entity'), v('calculated'))}
        {row('Investment Date', (p) => (
          <EditCell
            label={`Investment date of ${p.security || 'new position'}`}
            placeholder="MM/DD/YYYY"
            value={p.investmentDate ?? ''}
            onCommit={(t) => setField(p.id, { investmentDate: t.trim() || undefined })}
            error={dateError(p)}
            missing={isNewPosition(p) && !p.investmentDate}
            readOnly={ctx.readOnly}
          />
        ), v('calculated'))}
        {row('Invested Capital', (p) => (
          <EditCell
            label={`Invested capital in ${p.security || 'new position'}`}
            value={amt(p.investedCapital)}
            onCommit={(t) => setField(p.id, { investedCapital: parseNumber(t) ?? 0 })}
            missing={isNewPosition(p) && !(p.investedCapital > 0)}
            readOnly={ctx.readOnly || !money.isRecorded}
          />
        ), v('calculated', amt(total((p) => p.investedCapital))))}
        {/* P5: values that are not entered or not calculated yet are never shown as $0. */}
        {row('Loan Value', () => v('calculated', NOT_ENTERED), v('calculated', NOT_ENTERED))}
        {row('Shares', (p) => (
          <EditCell
            label={`Shares of ${p.security || 'new position'}`}
            value={num.format(p.shares)}
            onCommit={(t) => setField(p.id, { shares: parseNumber(t) ?? 0, sharesAsConverted: parseNumber(t) ?? 0 })}
            missing={isNewPosition(p) && !(p.shares > 0)}
            readOnly={ctx.readOnly}
          />
        ), v('calculated', num1.format(total((p) => p.shares))))}
        {row('Shares (as Converted)', (p) => v('calculated', num.format(p.sharesAsConverted)), v('calculated', num1.format(total((p) => p.sharesAsConverted))))}
        {row('Fully Diluted Ownership %', (p) => v('calculated', fdPct(p.sharesAsConverted)), v('calculated', fdPct(total((p) => p.sharesAsConverted))))}
        {row('Initial Liquidation Preference', (p) => v('calculated', amt(p.initialLiquidationPreference)), v('calculated', amt(total((p) => p.initialLiquidationPreference))))}
        {row('Liquidation Preference', () => v('calculated', NOT_CALCULATED), v('calculated', NOT_CALCULATED))}
        {row('Cash Distributions', () => v('editable', NOT_ENTERED), v('calculated', NOT_ENTERED))}
        {row('Proceeds from Sold Shares', () => v('editable', NOT_ENTERED), v('calculated', NOT_ENTERED))}
      </DataGrid>
    </CapTableLayout>
  );
}
