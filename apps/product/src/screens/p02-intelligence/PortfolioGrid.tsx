/**
 * The wide, configurable portfolio grid shared by Intelligence (Summaries,
 * Schedule of Investments, Daily NAV) and the firm Valuations page.
 *
 * It is a `DataGrid` + `Row` of grid-pattern cells under the platform's one
 * column header (`ColumnHeader`, AI-GUIDE R16) — Column Group Header,
 * Row Header, Grid Value Cell, and `AddColumn` for the trailing header —
 * so column tracks come from the headers and body cells fill them. The local
 * wrapper exists only for behaviour the DataGrid does not own:
 *
 * - a pinned (sticky-left) first column,
 * - `scrollTo`: scroll a named column to the left edge (the "Scrolled" frames),
 * - Collapsed Column Rails counting the columns hidden either side,
 * - `popover`: content anchored under one cell (the Cell trend popover).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  ButtonIcon, CollapsedColumnRail, ColumnGroupHeader, ColumnHeader, DataGrid, GridValueCell, Icon,
  Row, RowHeader, color, icons, zIndex, type SortDirection, type ValueKind,
} from '@scalar/design-system';
import { AddColumn } from '../../shell/AddColumn.js';

export interface GridCol {
  key: string;
  label: string;
  numeric?: boolean;
  /** Where the value comes from — calculated (default), editable or sourced. */
  kind?: ValueKind;
  /** Shows the in-header filter button (the Fund column). */
  filter?: boolean;
}

export interface GridRow {
  id: string;
  /** The row's name, rendered in the pinned Row Header. Plain text. */
  label: ReactNode;
  /** Makes the row header navigate (it stays a Row Header, not a text link). */
  href?: string;
  /** Plain text of the label, for sorting. */
  sortText: string;
  /** `undefined` renders a shaded Not Applicable cell; `''` an empty one. */
  values: Record<string, ReactNode | undefined>;
  /** Draws the trailing + on the row header (Daily NAV companies with a valuation). */
  expandable?: boolean;
}

export interface PortfolioGridProps {
  label: string;
  /**
   * Re-expresses a cell's text for the Currency Selector (`useMoney().amount`),
   * by column. Screens that show the chip pass it; text that is not a dollar
   * figure passes through.
   */
  money?: (text: string, columnKey: string) => string;
  /** Header of the pinned first column. */
  firstColumn: string;
  columns: GridCol[];
  rows: GridRow[];
  total?: Record<string, ReactNode>;
  groups?: Array<{ label: string; span: number }>;
  /** Column scrolled to the left edge on mount; `'end'` scrolls fully right. */
  scrollTo?: string;
  selectedCol?: string;
  focused?: { row: string; col: string };
  onCellClick?: (row: string, col: string) => void;
  onAddColumn?: () => void;
  addColumnLabel?: string;
  addColumnSelected?: boolean;
  /** Show the Collapsed Column Rails for hidden columns. */
  rails?: boolean;
  popover?: { row: string; col: string; content: ReactNode };
  /** Group the columns with the header's coloured top rule and a label tag instead of a separate group-header row. */
  groupByMark?: boolean;
}

/** One top-rule colour per column group (Data Entry Style), in order. */
const GROUP_MARKS = [true, 'series-1', 'positive', 'warning'] as const;

/** The pinned first column sticks to the grid's left edge while it scrolls sideways. */
const pin: CSSProperties = { position: 'sticky', left: 0, zIndex: 1 };
const pinBody: CSSProperties = { ...pin, background: color.bg.surface };
/** A pinned body cell is opaque (it covers cells scrolling under it), so it repeats the zebra stripe. */
const pinRow = (i: number): CSSProperties => ({ ...pin, background: i % 2 === 1 ? color.bg.subtle : color.bg.surface });

/** One-line values: long text truncates instead of growing the row. */
const clip: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 };

const numberOf = (v: ReactNode): number | null => {
  if (typeof v !== 'string') return null;
  const n = Number(v.replace(/[^0-9.-]/g, ''));
  return v.match(/\d/) && !Number.isNaN(n) ? n : null;
};

export function PortfolioGrid({
  label, firstColumn, columns, rows, total, groups, scrollTo, selectedCol, focused, onCellClick,
  onAddColumn, addColumnLabel = 'Add column', addColumnSelected, rails, popover, money, groupByMark,
}: PortfolioGridProps) {
  // Reading Data Style groups columns with the header's top rule (`mark`) and a `label` on the group's
  // first column, so no separate group-header row is needed. The rule alternates group to group.
  const groupOf = (index: number) => {
    let start = 0, shown = 0;
    for (let g = 0; g < (groups?.length ?? 0); g++) {
      const { span, label: text } = groups![g]!;
      // A group with no label (e.g. Status) carries no rule and does not take a colour.
      if (index < start + span) return text ? { g: shown, first: index === start, label: text } : undefined;
      if (text) shown++;
      start += span;
    }
    return undefined;
  };
  const outer = useRef<HTMLDivElement>(null);
  const [sort, setSort] = useState<{ key: string; dir: SortDirection }>({ key: '', dir: 'none' });
  const [hidden, setHidden] = useState({ left: 0, right: 0, pinnedW: 0 });
  const [anchor, setAnchor] = useState<{ left: number; top: number } | null>(null);
  // DataGrid renders role="table" (it is a table, not an APG grid), and it is the horizontal scroller.
  const scroller = () => outer.current?.querySelector<HTMLElement>('[role=table]') ?? null;

  const sorted = useMemo(() => {
    if (sort.dir === 'none') return rows;
    const val = (r: GridRow) => (sort.key === '__label' ? r.sortText : r.values[sort.key]);
    const out = [...rows].sort((a, b) => {
      const x = val(a), y = val(b);
      const nx = numberOf(x), ny = numberOf(y);
      if (nx !== null && ny !== null) return nx - ny;
      return String(x ?? '').localeCompare(String(y ?? ''));
    });
    return sort.dir === 'descending' ? out.reverse() : out;
  }, [rows, sort]);

  const cycle = (key: string) => () =>
    setSort((s) => ({
      key,
      dir: s.key !== key ? 'ascending' : s.dir === 'ascending' ? 'descending' : s.dir === 'descending' ? 'none' : 'ascending',
    }));
  const dirOf = (key: string): SortDirection => (sort.key === key ? sort.dir : 'none');

  /** Which value columns sit outside the visible band. */
  const measure = useCallback(() => {
    const el = scroller();
    if (!el) return;
    const pinnedW = el.querySelector<HTMLElement>('[data-pin="head"]')?.offsetWidth ?? 0;
    let left = 0, right = 0;
    el.querySelectorAll<HTMLElement>('[data-head]').forEach((h) => {
      const mid = h.offsetLeft + h.offsetWidth / 2;
      if (mid < el.scrollLeft + pinnedW) left++;
      else if (mid > el.scrollLeft + el.clientWidth) right++;
    });
    setHidden({ left, right, pinnedW });
  }, []);

  // Anchor the popover under its cell, and follow it when the grid scrolls.
  const place = useCallback(() => {
    const o = outer.current;
    const cell = popover && o?.querySelector<HTMLElement>(`[data-cell="${popover.row}|${popover.col}"]`);
    if (!o || !cell) { setAnchor(null); return; }
    const a = o.getBoundingClientRect();
    const c = cell.getBoundingClientRect();
    setAnchor({ left: c.left - a.left, top: c.bottom - a.top });
  }, [popover?.row, popover?.col]);

  useLayoutEffect(() => {
    const el = scroller();
    if (!el) return;
    if (scrollTo === 'end') el.scrollLeft = el.scrollWidth;
    else if (scrollTo) {
      const h = el.querySelector<HTMLElement>(`[data-head="${scrollTo}"]`);
      const pinnedW = el.querySelector<HTMLElement>('[data-pin="head"]')?.offsetWidth ?? 0;
      if (h) el.scrollLeft = h.offsetLeft - pinnedW;
    }
    measure();
    place();
  }, [scrollTo, measure, place]);

  useEffect(() => {
    const el = scroller();
    const on = () => { measure(); place(); };
    el?.addEventListener('scroll', on);
    window.addEventListener('resize', on);
    return () => {
      el?.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
    };
  }, [measure, place]);

  const page = (dir: 1 | -1) => () => {
    const el = scroller();
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.6, behavior: 'smooth' });
  };

  const valueCell = (row: GridRow, col: GridCol) => {
    const v = row.values[col.key];
    if (v === undefined) return <GridValueCell key={col.key} state="not-applicable" data-cell={`${row.id}|${col.key}`} />;
    const isFocused = focused?.row === row.id && focused.col === col.key;
    return (
      <GridValueCell
        key={col.key}
        data-cell={`${row.id}|${col.key}`}
        data-tour={isFocused ? 'numeric-highlight' : undefined}
        kind={col.kind ?? 'calculated'}
        state={isFocused ? 'focused' : 'default'}
        onClick={onCellClick ? () => onCellClick(row.id, col.key) : undefined}
        style={onCellClick ? { cursor: 'pointer' } : undefined}
      >
        {typeof v === 'string' ? <span title={money ? money(v, col.key) : v} style={clip}>{money ? money(v, col.key) : v}</span> : v}
      </GridValueCell>
    );
  };

  return (
    <div ref={outer} style={{ position: 'relative', minWidth: 0 }}>
      <DataGrid reading
        label={label}
        style={{ border: `1px solid ${color.stroke.divider}` }}
        groupHead={!groupByMark && groups && (
          <>
            <ColumnGroupHeader span={1} style={pinBody}>{' '}</ColumnGroupHeader>
            {groups.map((g) => <ColumnGroupHeader key={g.label} span={g.span}>{g.label}</ColumnGroupHeader>)}
            {onAddColumn && <ColumnGroupHeader span={1}>{' '}</ColumnGroupHeader>}
          </>
        )}
        head={
          <>
            <ColumnHeader grow={2} data-pin="head" style={pin} sort={dirOf('__label')} onSortChange={cycle('__label')}>
              {firstColumn}
            </ColumnHeader>
            {columns.map((c, ci) => {
              const grp = groupByMark ? groupOf(ci) : undefined;
              return (
              <ColumnHeader
                mark={grp ? GROUP_MARKS[grp.g % GROUP_MARKS.length] : undefined}
                label={grp?.first ? grp.label : undefined}
                key={c.key}
                data-head={c.key}
                numeric={c.numeric}
                selected={selectedCol === c.key}
                sort={dirOf(c.key)}
                onSortChange={cycle(c.key)}
                actions={c.filter ? (
                  <ButtonIcon variant="tertiary" size="xs" label={`Filter ${c.label}`} icon={<Icon size="s" tone="onBrand"><icons.FilterList /></Icon>} />
                ) : undefined}
              >
                {c.label}
              </ColumnHeader>
              );
            })}
            {onAddColumn && <AddColumn label={addColumnLabel} onClick={onAddColumn} open={addColumnSelected} />}
          </>
        }
      >
        {sorted.map((r, i) => (
          <Row key={r.id} zebra={i % 2 === 1}>
            <RowHeader href={r.href} icon={r.expandable ? <icons.Add /> : undefined} style={pinRow(i)}>{r.label}</RowHeader>
            {columns.map((c) => valueCell(r, c))}
            {onAddColumn && <GridValueCell>{''}</GridValueCell>}
          </Row>
        ))}

        {total && (
          <Row type="total">
            <RowHeader type="total" style={pin}>Total</RowHeader>
            {columns.map((c) => { const t = total[c.key]; return <GridValueCell key={c.key} kind="total">{typeof t === 'string' && money ? money(t, c.key) : t ?? ''}</GridValueCell>; })}
            {onAddColumn && <GridValueCell kind="total">{''}</GridValueCell>}
          </Row>
        )}
      </DataGrid>

      {rails && hidden.left > 0 && (
        <div style={{ position: 'absolute', top: '25%', left: hidden.pinnedW, zIndex: zIndex.sticky }}>
          <CollapsedColumnRail count={hidden.left} onExpand={page(-1)} />
        </div>
      )}
      {rails && hidden.right > 0 && (
        <div style={{ position: 'absolute', top: '25%', right: 0, zIndex: zIndex.sticky }}>
          <CollapsedColumnRail count={hidden.right} onExpand={page(1)} />
        </div>
      )}

      {popover && anchor && (
        <div style={{ position: 'absolute', left: anchor.left, top: anchor.top, zIndex: zIndex.overlay }}>
          {popover.content}
        </div>
      )}
    </div>
  );
}
