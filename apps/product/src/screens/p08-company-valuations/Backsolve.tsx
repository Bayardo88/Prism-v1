/**
 * Valuations — Backsolve. Solve for the equity value implied by a recent
 * transaction: pick one or more allocation methods (each weighted), the
 * security that transacted and its shares, and read the implied equity and
 * enterprise value.
 *
 * The validation is real, not drawn:
 * - Two allocation-method columns with the same method are both flagged
 *   ("The allocation method must be unique"); "Add allocation method" adds a
 *   Waterfall column, so adding a second one without changing it trips this.
 * - Save with errors raises the page Banner listing the approach to fix, and
 *   flags every target security still missing its shares.
 * - Any change marks the page dirty; leaving it by any in-app link while dirty
 *   asks first (ConfirmationDialog).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Banner, Button, DataGrid, ColumnHeader, Switch, GridValueCell,
  Icon, InCellControl, InlineEdit, Row, RowLabelCell, SelectMenu, SelectMenuOption, Tooltip, icons, space,
} from '@scalar/design-system';
import type { ScreenProps } from '../../types.js';
import { companyById, num, type Company } from '../../data/fixtures.js';
import { href } from '../../router.js';
import { routes } from '../../routes.js';
import { Anchor } from '../p07-company-cap-table/Anchor.js';
import { ValuationsLayout } from './ValuationsLayout.js';
import { ALLOCATION_METHODS, targetSecuritiesFor } from './data.js';
import { useDirtyGuard } from '../../domain/useDirtyGuard.js';
import { useValuationContext } from '../../domain/context.js';
import { parseNumber, weightIssue } from '../../domain/validation.js';
import { pct1 } from '../../domain/display.js';
import { EditCell } from '../../shell/EditCell.js';
import { ABSENCE_LABEL } from '../../domain/display.js';

interface Method { id: string; method: string; capTable: string; weight: number }
interface Target { id: string; security?: string; shares?: number }

const APPROACH_NAME = 'Backsolve_416';
const UNIQUE = 'The allocation method must be unique';
const MAX_METHODS = 3;
let seq = 0;
const uid = () => `r${++seq}`;

const one = (): Method[] => [{ id: uid(), method: 'Waterfall', capTable: 'Primary Captable', weight: 100 }];
const three = (): Method[] => [
  { id: uid(), method: 'Waterfall', capTable: 'Primary Captable', weight: 100 },
  { id: uid(), method: 'Waterfall', capTable: 'Primary Captable', weight: 0 },
  { id: uid(), method: 'Waterfall', capTable: 'Primary Captable', weight: 0 },
];

interface Model {
  methods: Method[];
  targets: Target[];
  dirty: boolean;
  showErrors: boolean;
  menu: string | null;
}

function initial(state: string, company: Company): Model {
  const securities = targetSecuritiesFor(company);
  const base: Model = { methods: one(), targets: [{ id: uid() }], dirty: false, showErrors: false, menu: null };
  switch (state) {
    case 'duplicate-methods':
      return { ...base, methods: three(), dirty: true };
    case 'method-menu': {
      const methods = three();
      return { ...base, methods, dirty: true, menu: `method:${methods[0]!.id}` };
    }
    case 'security-selected':
    case 'unsaved-confirm':
    case 'validation-banner':
      return {
        ...base,
        methods: three(),
        targets: [{ id: uid(), security: securities[securities.length - 1] }, { id: uid() }],
        dirty: true,
        showErrors: state === 'validation-banner',
      };
    default:
      return base;
  }
}

/** Nothing is solved in the prototype, so every result reads "Not calculated" — never a placeholder $0 (P5). */
const NOT_CALCULATED = ABSENCE_LABEL['not-calculated'];

export function Backsolve({ state, params }: ScreenProps) {
  const company = companyById(params.companyId);
  const ctx = useValuationContext(company);
  // The measurement's own Cap Table versions (P1), not a fixed list.
  const capTables = ctx.measurement.capTables.map((v) => v.name);
  const [m, setM] = useState<Model>(() => initial(state, company));
  // Columns and rows the user just added get a brand-blue focus ring until they are filled in.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const markFresh = (id: string) => setFresh((f) => new Set(f).add(id));
  const [showMarket, setShowMarket] = useState(true);
  const [openAlloc, setOpenAlloc] = useState(true);
  const [openPsv, setOpenPsv] = useState(true);
  const [adjust, setAdjust] = useState<'Enterprise Value' | 'Equity Value'>('Enterprise Value');
  const [adjPct, setAdjPct] = useState(0);
  const [approachMenu, setApproachMenu] = useState(state === 'add-approach-menu');
  const bottom = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setM(initial(state, company));
    setApproachMenu(state === 'add-approach-menu');
    if (state === 'scrolled') bottom.current?.scrollIntoView({ block: 'end' });
  }, [state]);

  const update = (patch: Partial<Model> | ((cur: Model) => Partial<Model>)) =>
    setM((cur) => ({ ...cur, ...(typeof patch === 'function' ? patch(cur) : patch) }));

  /* ---- validation ---- */
  const duplicates = useMemo(() => {
    const count = new Map<string, number>();
    for (const x of m.methods) count.set(x.method, (count.get(x.method) ?? 0) + 1);
    return new Set(m.methods.filter((x) => (count.get(x.method) ?? 0) > 1).map((x) => x.id));
  }, [m.methods]);
  const missingShares = m.targets.filter((t) => t.shares === undefined);
  const needsShares = (t: Target) => m.showErrors && t.shares === undefined;
  // P7: the allocation weightings total exactly 100% (DOC) — reported, never rescaled.
  const weights = weightIssue(m.methods.map((x) => x.weight), 'Allocation weightings');
  const hasErrors = duplicates.size > 0 || missingShares.length > 0 || weights !== null;

  const save = () => {
    if (hasErrors) {
      update({ showErrors: true, menu: null });
      top.current?.scrollIntoView({ block: 'start' });
    } else {
      update({ dirty: false, showErrors: false });
    }
  };

  /* ---- unsaved-changes guard (P9): links, reloads and version switches ask first ---- */
  const guard = useDirtyGuard(m.dirty, {
    initiallyOpen: state === 'unsaved-confirm',
    initialHref: href(routes.company.valuationSummary(company.id)),
    onDiscard: () => update({ dirty: false }),
  });

  /* ---- edits ---- */
  const toggleMenu = (key: string) => update((cur) => ({ menu: cur.menu === key ? null : key }));
  const setMethod = (id: string, patch: Partial<Method>) =>
    update((cur) => ({ methods: cur.methods.map((x) => (x.id === id ? { ...x, ...patch } : x)), dirty: true, menu: null }));
  const addMethod = () => {
    const id = uid();
    markFresh(id);
    update((cur) => ({
      methods: [...cur.methods, { id, method: 'Waterfall', capTable: 'Primary Captable', weight: 0 }],
      dirty: true,
    }));
  };
  const setSecurity = (id: string, security: string) =>
    update((cur) => {
      const targets = cur.targets.map((t) => (t.id === id ? { ...t, security } : t));
      // Choosing the last row's security opens a fresh row beneath it.
      if (targets[targets.length - 1]?.security) targets.push({ id: uid() });
      return { targets, dirty: true, menu: null };
    });
  const setShares = (id: string, raw: string) => {
    const n = Number(raw.replace(/[^0-9.]/g, ''));
    update((cur) => ({
      targets: cur.targets.map((t) => (t.id === id ? { ...t, shares: raw.trim() && Number.isFinite(n) ? n : undefined } : t)),
      dirty: true,
    }));
  };
  const emptyRows = m.targets.filter((t) => !t.security).length;
  const addRowDisabled = emptyRows > 0 && m.targets.length > 1;

  /* ---- cells ---- */
  const securities = targetSecuritiesFor(company);
  const menuOf = (key: string, label: string, options: readonly string[], value: string | undefined, choose: (v: string) => void) =>
    m.menu === key && (
      <SelectMenu label={label}>
        {options.map((o) => <SelectMenuOption key={o} selected={o === value} onSelect={() => choose(o)}>{o}</SelectMenuOption>)}
      </SelectMenu>
    );

  const methodCell = (x: Method) => {
    const key = `method:${x.id}`;
    const dup = duplicates.has(x.id);
    const open = m.menu === key;
    const control = (
      <InCellControl
        type="select"
        label="Allocation method"
        open={open}
        state={dup && !open ? 'error' : 'default'}
        errorMessage={dup ? UNIQUE : undefined}
        onClick={() => toggleMenu(key)}
      >
        {x.method}
      </InCellControl>
    );
    return (
      <Anchor key={x.id} menu={menuOf(key, 'Allocation method', ALLOCATION_METHODS, x.method, (v) => setMethod(x.id, { method: v }))}>
        {control}
        {/* While a duplicate's menu is open, the rule is spelled out over the cell. The
            Tooltip hangs off a zero-size marker so it doesn't wrap (and shrink) the control. */}
        {dup && open && (
          <div style={{ position: 'absolute', top: `calc(${space.m} * -1)`, left: '50%' }}>
            <Tooltip content={UNIQUE} position="top" open>
              <span aria-hidden />
            </Tooltip>
          </div>
        )}
      </Anchor>
    );
  };

  const capTableCell = (x: Method) => {
    const key = `cap:${x.id}`;
    return (
      <Anchor key={x.id} menu={menuOf(key, 'Cap table', capTables, x.capTable, (v) => setMethod(x.id, { capTable: v }))}>
        <InCellControl type="select" label="Cap table selection" open={m.menu === key} onClick={() => toggleMenu(key)}>{x.capTable}</InCellControl>
      </Anchor>
    );
  };

  const methodRow = (label: string, type: 'line-item' | 'child', cells: ReactNode[], total: ReactNode) => (
    <Row key={label} aria-label={label}>
      <RowLabelCell type={type}>{label}</RowLabelCell>
      {cells}
      {total}
    </Row>
  );
  const V = 'minmax(max-content, 171fr)';
  const addButton = (label: string, disabled: boolean, onClick: () => void) => (
    <Button variant="secondary" size="xs" trailingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>} disabled={disabled} onClick={onClick}>{label}</Button>
  );
  const bandLabel = (label: string, open: boolean, toggle: () => void, action?: ReactNode) => (
    <RowLabelCell type="group-header" expanded={open} onToggle={toggle} toggleLabel={label} style={{ gridColumn: 'auto' }}>
      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: space.xs }}>{label}{action}</span>
    </RowLabelCell>
  );

  const n = m.methods.length;
  const totalWeight = m.methods.reduce((a, x) => a + x.weight, 0);
  const banner = m.showErrors && hasErrors;

  return (
    <ValuationsLayout
      company={company}
      tab="backsolve"
      approachMenuOpen={approachMenu}
      onApproachMenuChange={setApproachMenu}
      errorTab={banner ? 'backsolve' : undefined}
      onSave={save}
      toolbarExtra={<Switch size="s" checked={showMarket} onChange={(e) => setShowMarket(e.target.checked)}>Show Market Adjustment</Switch>}
      saveState={m.dirty ? 'unsaved' : 'no-changes'}
      overlay={guard.dialog}
    >
      <div ref={top} style={{ display: 'flex', flexDirection: 'column', gap: space['2xl'], alignItems: 'flex-start' }}>
        {banner && (
          <Banner
            tone="negative"
            title="To proceed, please correct the highlighted errors in the table cells or invalid characters in the approach names:"
            issues={[
              { label: APPROACH_NAME, onClick: () => top.current?.scrollIntoView({ block: 'start' }) },
              ...(weights ? [{ label: weights.message }] : []),
            ]}
          />
        )}

        <DataGrid entry
          label="Backsolve allocation"
          columns={['minmax(max-content, 264fr)', ...m.methods.map(() => V), V]}
          style={{ width: `${((264 + 171 * (n + 1)) / 1408) * 100}%`, overflow: 'visible' }}
          head={
            <>
              <ColumnHeader tone="subtle">Backsolve</ColumnHeader>
              {m.methods.map((x) => <ColumnHeader tone="subtle" key={x.id} pending={fresh.has(x.id) && x.weight === 0}>{''}</ColumnHeader>)}
              <ColumnHeader tone="subtle" numeric>{''}</ColumnHeader>
            </>
          }
        >
          <Row type="total" aria-label="Allocation Method">
            {bandLabel('Allocation Method', openAlloc, () => setOpenAlloc((o) => !o), addButton('Add', n >= MAX_METHODS, addMethod))}
            {m.methods.map(methodCell)}
            <GridValueCell kind="total">Backsolve Total</GridValueCell>
          </Row>
          {openAlloc && methodRow('Cap Table Selection', 'line-item', m.methods.map(capTableCell), <GridValueCell />)}
          {openAlloc && methodRow('Allocation Backsolve Weighting', 'line-item',
            m.methods.map((x) => (
              <EditCell
                key={x.id}
                label={`${x.method} backsolve weighting`}
                value={pct1(x.weight)}
                onCommit={(t) => setMethod(x.id, { weight: parseNumber(t) ?? 0 })}
                error={m.showErrors && weights ? weights.message : null}
                missing={fresh.has(x.id) && x.weight === 0}
              />
            )),
            <GridValueCell state={m.showErrors && weights ? 'error' : 'default'} errorMessage={m.showErrors && weights ? weights.message : undefined}>
              {pct1(totalWeight)}
            </GridValueCell>)}
          <Row type="total" aria-label="Present Share Values">
            {bandLabel('Present Share Values', openPsv, () => setOpenPsv((o) => !o))}
            {m.methods.map((x) => <GridValueCell key={x.id} kind="total" />)}
            <GridValueCell kind="total" />
          </Row>
          {openPsv && securities.map((s) => methodRow(s, 'child',
            m.methods.map((x) => <GridValueCell key={x.id}>{NOT_CALCULATED}</GridValueCell>), <GridValueCell>{NOT_CALCULATED}</GridValueCell>))}
        </DataGrid>

        <DataGrid entry
          label="Target securities"
          columns={['minmax(max-content, 264fr)', V, V, V]}
          style={{ width: `${((264 + 171 * 3) / 1408) * 100}%`, overflow: 'visible' }}
          head={
            <>
              <ColumnHeader tone="subtle" actions={addButton('Add', addRowDisabled, () => { const id = uid(); markFresh(id); update((cur) => ({ targets: [...cur.targets, { id }] })); })}>Security</ColumnHeader>
              <ColumnHeader tone="subtle" numeric>Shares</ColumnHeader>
              <ColumnHeader tone="subtle" numeric>Per Share Value</ColumnHeader>
              <ColumnHeader tone="subtle" numeric>Total Value</ColumnHeader>
            </>
          }
        >
          {m.targets.map((t) => {
            const key = `sec:${t.id}`;
            const err = needsShares(t);
            return (
              <Row key={t.id} aria-label={t.security ?? 'New target security'} pending={fresh.has(t.id) && (!t.security || t.shares === undefined)}>
                {t.security ? (
                  <RowLabelCell>{t.security}</RowLabelCell>
                ) : (
                  <Anchor align="left" menu={menuOf(key, 'Security', securities, t.security, (v) => setSecurity(t.id, v))}>
                    <InCellControl type="select" label="Security" open={m.menu === key} missing={fresh.has(t.id)} onClick={() => toggleMenu(key)}>
                      {t.security ?? 'Select Security'}
                    </InCellControl>
                  </Anchor>
                )}
                <GridValueCell kind="editable" state={err ? 'error' : 'default'} errorMessage={err ? 'Enter the shares for this security' : undefined} missing={fresh.has(t.id) && t.shares === undefined}>
                  <InlineEdit
                    label={`Shares of ${t.security ?? 'target security'}`}
                    placeholder="Enter data"
                    value={t.shares !== undefined ? num.format(t.shares) : ''}
                    onCommit={(v) => setShares(t.id, v)}
                  />
                </GridValueCell>
                <GridValueCell>{NOT_CALCULATED}</GridValueCell>
                <GridValueCell>{NOT_CALCULATED}</GridValueCell>
              </Row>
            );
          })}
          <Row type="total" aria-label="Target Value">
            <RowLabelCell type="total">Target Value</RowLabelCell>
            <GridValueCell kind="total">{num.format(m.targets.reduce((a, t) => a + (t.shares ?? 0), 0))}</GridValueCell>
            <GridValueCell kind="total" />
            <GridValueCell kind="editable">{NOT_CALCULATED}</GridValueCell>
          </Row>
        </DataGrid>

        <DataGrid entry
          label="Backsolve summary"
          columns={['minmax(max-content, 264fr)', V]}
          style={{ width: `${((264 + 171) / 1408) * 100}%` }}
          head={
            <>
              <ColumnHeader tone="subtle">Backsolve Summary</ColumnHeader>
              <ColumnHeader tone="subtle">{''}</ColumnHeader>
            </>
          }
        >
          <Row aria-label="Implied Equity Value">
            <RowLabelCell>Implied Equity Value</RowLabelCell>
            <GridValueCell>{NOT_CALCULATED}</GridValueCell>
          </Row>
          <Row aria-label="Enterprise Value">
            <RowLabelCell>Enterprise Value</RowLabelCell>
            <GridValueCell>{NOT_CALCULATED}</GridValueCell>
          </Row>
        </DataGrid>

        {showMarket && (
          <div ref={bottom} style={{ width: '100%', paddingBottom: space.xl }}>
            <DataGrid entry
              label="Market adjustment"
              columns={['minmax(max-content, 264fr)', V]}
              style={{ width: `${((264 + 171) / 1408) * 100}%`, overflow: 'visible' }}
              head={
                <>
                  <ColumnHeader tone="subtle">Market Adjustment</ColumnHeader>
                  <ColumnHeader tone="subtle">{''}</ColumnHeader>
                </>
              }
            >
              <Row type="input" aria-label="As of Date">
                <RowLabelCell>As of Date</RowLabelCell>
                <InCellControl type="date" label="As of date" />
              </Row>
              <Row type="input" aria-label="Public Comps Approach">
                <RowLabelCell>Public Comps Approach</RowLabelCell>
                <InCellControl type="select" label="Public comps approach" />
              </Row>
              <Row aria-label="Metric">
                <RowLabelCell>Metric</RowLabelCell>
                <GridValueCell>Market Cap</GridValueCell>
              </Row>
              <Row type="input" aria-label="Market Adjustment">
                <RowLabelCell>Market Adjustment</RowLabelCell>
                <EditCell label="Market adjustment" value={`${adjPct.toFixed(2)}%`} onCommit={(t) => { setAdjPct(parseNumber(t) ?? 0); update({ dirty: true }); }} />
              </Row>
              <Row type="input" aria-label="Value to Adjust">
                <RowLabelCell>Value to Adjust</RowLabelCell>
                <InCellControl type="select" label="Value to adjust" onClick={() => setAdjust((a) => (a === 'Enterprise Value' ? 'Equity Value' : 'Enterprise Value'))}>{adjust}</InCellControl>
              </Row>
              <Row aria-label="Adjusted Enterprise Value">
                <RowLabelCell>Adjusted Enterprise Value</RowLabelCell>
                <GridValueCell>{NOT_CALCULATED}</GridValueCell>
              </Row>
              <Row aria-label="Adjusted Equity Value">
                <RowLabelCell>Adjusted Equity Value</RowLabelCell>
                <GridValueCell>{NOT_CALCULATED}</GridValueCell>
              </Row>
            </DataGrid>
          </div>
        )}
      </div>
    </ValuationsLayout>
  );
}
