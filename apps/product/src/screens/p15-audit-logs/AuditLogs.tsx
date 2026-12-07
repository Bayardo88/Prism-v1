import { useMemo, useState } from 'react';
import {
  Button, ButtonIcon, Cell, Chip, ColumnHeader, DataGrid, FilterBar, FloatingLabelInput, FloatingLabelSelect, Icon,
  Modal, Row, RowHeader, Text, icons, space,
} from '@scalar/design-system';
import { PageHeader } from '../../shell/PageHeader.js';
import { formatDateTime, parseUsDate } from '../../domain/index.js';
import type { ScreenProps } from '../../types.js';
import { AppFrame, scrollBody } from '../../shell/AppFrame.js';
import { href } from '../../router.js';
import { routes } from '../../routes.js';
import { firm } from '../../data/fixtures.js';
import { auditLog, type LogEntry } from './data.js';
import { describeChanges, summarize } from './describe.js';

/**
 * Column tracks: every column is its content's width except Details, which takes
 * the rest and truncates (its payload would otherwise size the track).
 */
const columns = [...Array.from({ length: 6 }, () => 'max-content'), 'minmax(0, 1fr)'];

const PAGE = 9;

/** Products map to the features they write: Portfolio Valuations covers every log shown here. */
const PRODUCT_FEATURES: Record<string, string[] | 'all'> = {
  'Portfolio Valuations': 'all', Intelligence: [], Waterfalls: [], Documents: ['Documents'],
};
const actionChip = { CREATE: 'positive', UPDATE: 'info', DELETE: 'negative' } as const;

interface Filters { start: string; end: string; product: string; action: string; q: string }
const NO_FILTERS: Filters = { start: '', end: '', product: 'Portfolio Valuations', action: '', q: '' };

export function AuditLogs(_: ScreenProps) {
  const [shown, setShown] = useState(PAGE);
  const [sort, setSort] = useState<'asc' | 'desc'>('desc');
  const [open, setOpen] = useState<LogEntry | undefined>();
  const [draft, setDraft] = useState<Filters>(NO_FILTERS);
  const [applied, setApplied] = useState<Filters>(NO_FILTERS);
  const [tried, setTried] = useState(false);

  const startIso = draft.start ? parseUsDate(draft.start) : undefined;
  const endIso = draft.end ? parseUsDate(draft.end) : undefined;
  const startError = draft.start && !startIso ? 'Use MM/DD/YYYY' : undefined;
  const endError = draft.end && !endIso ? 'Use MM/DD/YYYY' : startIso && endIso && endIso < startIso ? 'End date is before the start date' : undefined;

  const apply = () => {
    setTried(true);
    if (startError || endError) return;
    setApplied(draft);
    setShown(PAGE);
  };
  const reset = () => { setDraft(NO_FILTERS); setApplied(NO_FILTERS); setTried(false); setShown(PAGE); };

  const matching = useMemo(() => {
    const a = applied;
    const from = a.start ? parseUsDate(a.start) : undefined;
    const to = a.end ? parseUsDate(a.end) : undefined;
    const features = PRODUCT_FEATURES[a.product] ?? 'all';
    return auditLog.filter((l) => {
      const day = l.at.slice(0, 10);
      if (from && day < from) return false;
      if (to && day > to) return false;
      if (a.action && l.action !== a.action) return false;
      const q = a.q.trim().toLowerCase();
      if (q && ![l.user, l.company, l.object, l.feature].some((v) => v.toLowerCase().includes(q))) return false;
      return features === 'all' || features.includes(l.feature);
    });
  }, [applied]);
  const exportCsv = () => {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const body = matching.map((l) => [formatDateTime(l.at), l.user, l.feature, l.company, l.object, l.action, summarize(describeChanges(l.details))].map(esc).join(','));
    const blob = new Blob([['Timestamp,User,Feature,Company,Object Modified,Action,Details', ...body].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'audit-logs.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const rows = matching.slice(0, shown);
  const ordered = sort === 'desc' ? rows : [...rows].reverse();

  return (
    <AppFrame
      area="settings"
      overlay={open && (
        <Modal
          open
          onClose={() => setOpen(undefined)}
          title={`${open.object} · ${open.action}`}
          footer={<Button variant="tertiary" onClick={() => setOpen(undefined)}>Close</Button>}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: space.s }}>
            <Text step="s" tone="secondary">{formatDateTime(open.at)} · {open.user} · {open.feature} · {open.company}</Text>
            <ul style={{ margin: 0, paddingLeft: space.l }}>
              {describeChanges(open.details).map((c) => <li key={c.label}><Text as="span" step="m">{c.label}: <b>{c.value}</b></Text></li>)}
            </ul>
            <Text step="s" tone="secondary">Raw record</Text>
            <Text step="s" as="pre" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{open.details}</Text>
          </div>
        </Modal>
      )}
    >
      <PageHeader title="Audit Logs" />
      <main style={{ ...scrollBody, padding: space.l, display: 'flex', flexDirection: 'column', gap: space.m }}>
        <FilterBar label="Filter By">
          {/* Two rows on a four-column grid: what to look for, then when and what. The buttons close the second row. */}
          <div style={{ flex: '1 1 100%', display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: `${space.m} ${space.s}`, alignItems: 'start' }}>
            <div style={{ gridColumn: 'span 2' }}>
              <FloatingLabelInput
                label="Search user, company or object"
                value={draft.q}
                onChange={(e) => setDraft({ ...draft, q: e.target.value })}
                onKeyDown={(e) => { if (e.key === 'Enter') apply(); }}
              />
            </div>
            <FloatingLabelSelect label="Business unit" defaultValue="">
              <option value="">All business units</option>
              <option>{firm.name}</option>
            </FloatingLabelSelect>
            <FloatingLabelSelect label="Product" value={draft.product} onChange={(e) => setDraft({ ...draft, product: e.target.value })}>
              {Object.keys(PRODUCT_FEATURES).map((p) => <option key={p}>{p}</option>)}
            </FloatingLabelSelect>
            <FloatingLabelInput
              label="Start date"
              inputMode="numeric"
              value={draft.start}
              onChange={(e) => setDraft({ ...draft, start: e.target.value })}
              state={tried && startError ? 'error' : 'default'}
              helperText={tried && startError ? startError : 'MM/DD/YYYY'}
            />
            <FloatingLabelInput
              label="End date"
              inputMode="numeric"
              value={draft.end}
              onChange={(e) => setDraft({ ...draft, end: e.target.value })}
              state={tried && endError ? 'error' : 'default'}
              helperText={tried && endError ? endError : 'MM/DD/YYYY'}
            />
            <FloatingLabelSelect label="Action" value={draft.action} onChange={(e) => setDraft({ ...draft, action: e.target.value })}>
              <option value="">All actions</option>
              <option>CREATE</option>
              <option>UPDATE</option>
              <option>DELETE</option>
            </FloatingLabelSelect>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: space.s }}>
              <Button variant="tertiary" onClick={reset}>Clear</Button>
              <Button variant="primary" leadingIcon={<Icon size="s" tone="inherit"><icons.Refresh /></Icon>} onClick={apply}>
                Apply filters
              </Button>
            </div>
          </div>
        </FilterBar>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
          <Text step="m" tone="secondary" role="status">Showing {rows.length} of {matching.length} logs. Times are in your local time zone.</Text>
          <Button variant="secondary" disabled={matching.length === 0} onClick={exportCsv} leadingIcon={<Icon size="s" tone="inherit"><icons.CloudDownload /></Icon>}>Export CSV</Button>
        </div>

        <DataGrid reading
          label="Audit log"
          columns={columns}
          head={
            <>
              <ColumnHeader sort={sort} onSortChange={setSort}>Timestamp</ColumnHeader>
              <ColumnHeader>User</ColumnHeader>
              <ColumnHeader>Feature</ColumnHeader>
              <ColumnHeader>Company</ColumnHeader>
              <ColumnHeader>Object Modified</ColumnHeader>
              <ColumnHeader>Action</ColumnHeader>
              <ColumnHeader>Details</ColumnHeader>
            </>
          }
        >
          {ordered.map((r, i) => (
            <Row key={r.id} zebra={i % 2 === 1}>
              <Cell>{formatDateTime(r.at)}</Cell>
              <Cell>{r.user}</Cell>
              <Cell>{r.feature}</Cell>
              <RowHeader role="gridcell" href={href(routes.company.summary(r.companyId))}>{r.company}</RowHeader>
              <Cell>{r.object}</Cell>
              <Cell><Chip size="s" styleVariant={actionChip[r.action]}>{r.action}</Chip></Cell>
              <Cell style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: space.xs, minWidth: 0 }}>
                  <ButtonIcon
                    variant="tertiary"
                    size="s"
                    label={`View details of ${r.object}`}
                    icon={<Icon size="s" tone="inherit"><icons.Search /></Icon>}
                    onClick={() => setOpen(r)}
                  />
                  <Text step="s" tone="secondary" truncate>{summarize(describeChanges(r.details))}</Text>
                </div>
              </Cell>
            </Row>
          ))}
        </DataGrid>

        {matching.length === 0 && <Text step="m" tone="secondary">No logs match these filters. Clear them to see every log.</Text>}
        {shown < matching.length && (
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <Button variant="tertiary" onClick={() => setShown((n) => n + PAGE)}>Load more</Button>
          </div>
        )}
      </main>
    </AppFrame>
  );
}
