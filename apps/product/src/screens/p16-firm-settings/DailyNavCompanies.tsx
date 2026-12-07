import { useMemo, useState } from 'react';
import {
  Alert, Banner, Button, Cell, CheckboxItem, Chip, ColumnHeader, DataGrid, FormField, GridValueCell, Heading,
  Icon, Input, Link, Modal, Row, RowHeader, Select, Text, icons, space,
} from '@scalar/design-system';
import { EditCell } from '../../shell/EditCell.js';
import { formatDate, useEditor } from '../../domain/index.js';
import type { ScreenProps } from '../../types.js';
import { href } from '../../router.js';
import { routes } from '../../routes.js';
import { db } from '../../data/fixtures.js';
import { FirmSettingsFrame, type FirmSettingsEditor } from './FirmSettingsFrame.js';

/** Threshold columns: header, and the firm default each empty cell inherits. */
const thresholds = [
  { key: 'ciqShort', group: 'Capital IQ', label: 'Capital IQ short window', short: 'Short', help: 'Capital IQ change over the short window', inherit: '1%' },
  { key: 'ciqLong', group: 'Capital IQ', label: 'Capital IQ long window', short: 'Long', help: 'Capital IQ change over the long window', inherit: '5%' },
  { key: 'ciqVal', group: 'Capital IQ', label: 'Capital IQ since valuation', short: 'Since val.', help: 'Capital IQ change since the last valuation', inherit: '5%' },
  { key: 'secShort', group: 'Secondary', label: 'Secondary short window', short: 'Short', help: 'Secondary transaction change over the short window', inherit: '1%' },
  { key: 'secLong', group: 'Secondary', label: 'Secondary long window', short: 'Long', help: 'Secondary transaction change over the long window', inherit: '5%' },
  { key: 'secVal', group: 'Secondary', label: 'Secondary since valuation', short: 'Since val.', help: 'Secondary transaction change since the last valuation', inherit: '5%' },
  { key: 'mark', label: 'Change from mark', short: 'vs Mark', help: 'Change from the current mark. Blank means no alert.', inherit: 'Inherit' },
];

/**
 * Column tracks. The threshold columns hold inputs, whose intrinsic width would
 * push the default `minmax(max-content, 1fr)` tracks past 1440, so they share the
 * spare width from zero; the text columns keep their one-line header width.
 */
const columns = [
  'minmax(max-content, 1.6fr)', 'max-content', 'max-content',
  ...thresholds.map(() => 'minmax(max-content, 1fr)'),
  'max-content',
];

/** The NAV day every enabled company is on (the open NAV day in the frames). */
const NAV_DAY = formatDate('2026-09-22');

function AlexandriaModal({ company, onClose, onLink }: { company: string; onClose: () => void; onLink: () => void }) {
  const [query, setQuery] = useState('');
  return (
    <Modal
      open
      size="m"
      onClose={onClose}
      title={`Alexandria company — ${company}`}
      footer={<Button variant="tertiary" onClick={onClose}>Done</Button>}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: space.m }}>
        <Text step="m" tone="secondary">Not linked to an external company profile.</Text>
        <FormField helperText="Defaults to this company's name and website. Names are matched literally, so try a legal or alternate name if there is no hit.">
          <Input
            aria-label="Search by company name"
            placeholder="Search by company name…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            leadingIcon={<Icon size="s" tone="secondary"><icons.Search /></Icon>}
          />
        </FormField>
        {query.trim().length >= 2 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
            <Text step="m">{company} (match for “{query.trim()}”)</Text>
            <Button variant="primary" size="s" onClick={onLink}>Link profile</Button>
          </div>
        ) : (
          <Alert tone="info">No match in external company database. Try the company's legal or alternate name.</Alert>
        )}
      </div>
    </Modal>
  );
}

interface Draft {
  /** Companies the user switched on or off; absent means the company's current setting. */
  enabled: Record<string, boolean>;
  /** Threshold overrides by `${companyId}:${key}`. Absent means inherit the firm default. */
  values: Record<string, string>;
}

/** A threshold is a percentage from 0 to 100; "Inherit" is the only word allowed in the Mark column. */
function thresholdError(key: string, text: string): string | undefined {
  const t = text.trim();
  if (!t) return undefined;
  if (key === 'mark' && t.toLowerCase() === 'inherit') return undefined;
  const n = Number(t.replace('%', ''));
  return Number.isFinite(n) && n >= 0 && n <= 100 ? undefined : 'Enter a number from 0 to 100';
}

export function DailyNavCompanies({ state }: ScreenProps) {
  const [linking, setLinking] = useState<string | undefined>(state === 'alexandria-modal' ? 'ABC Co' : undefined);
  const [query, setQuery] = useState('');
  const [linked, setLinked] = useState<Set<string>>(() => new Set());
  const [show, setShow] = useState<'all' | 'on' | 'off'>('all');
  const rows = useMemo(() => db.companies.all(), []);

  const ed = useEditor<Draft>(() => ({ enabled: {}, values: {} }), {
    validate: (d) => Object.entries(d.values).flatMap(([k, v]) => {
      const [id, key] = k.split(':') as [string, string];
      const reason = thresholdError(key, v);
      const name = rows.find((r) => r.id === id)?.name ?? id;
      return reason ? [{ label: `${name}: ${thresholds.find((t) => t.key === key)?.label ?? key}. ${reason}` }] : [];
    }),
  });
  const isOn = (c: { id: string; dailyNav: boolean }) => ed.data.enabled[c.id] ?? c.dailyNav;

  const shown = useMemo(() => rows.filter((c) => {
    if (query && !c.name.toLowerCase().includes(query.trim().toLowerCase())) return false;
    const on = ed.data.enabled[c.id] ?? c.dailyNav;
    return show === 'all' || (show === 'on') === on;
  }), [rows, query, show, ed.data.enabled]);

  const enabledCount = rows.filter(isOn).length;
  const setMany = (on: boolean) => ed.update((d) => ({ ...d, enabled: { ...d.enabled, ...Object.fromEntries(shown.map((c) => [c.id, on])) } }));

  return (
    <FirmSettingsFrame
      tab="dailyNavCompanies"
      editor={ed as unknown as FirmSettingsEditor}
      overlay={<>{linking && <AlexandriaModal company={linking} onClose={() => setLinking(undefined)} onLink={() => { setLinked((s) => new Set(s).add(linking)); setLinking(undefined); }} />}</>}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: space.xs }}>
        <Heading level={1} step="l">Daily NAV Companies</Heading>
        <Text step="s" tone="secondary">
          Enable Daily NAV per company, override alert thresholds, and link the Alexandria profile. A cell showing a grey
          default inherits the firm default. <Link size="s" href={href(routes.firmSettings.dailyNav)}>Edit firm defaults.</Link>
        </Text>
      </div>
      {ed.showErrors && (
        <Banner tone="negative" title="Fix these thresholds before saving" issues={ed.issues} />
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: space.m }}>
        <div style={{ width: '24rem', maxWidth: '100%' }}>
          <Input
            type="search"
            aria-label="Search companies"
            placeholder="Search companies"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            leadingIcon={<Icon size="s" tone="secondary"><icons.Search /></Icon>}
          />
        </div>
        <div style={{ width: '14rem' }}>
          <Select aria-label="Show companies" value={show} onChange={(e) => setShow(e.target.value as typeof show)}>
            <option value="all">All companies</option>
            <option value="on">Daily NAV on</option>
            <option value="off">Daily NAV off</option>
          </Select>
        </div>
        <Button variant="secondary" disabled={shown.length === 0} onClick={() => setMany(true)}>Turn on shown ({shown.length})</Button>
        <Button variant="secondary" disabled={shown.length === 0} onClick={() => setMany(false)}>Turn off shown ({shown.length})</Button>
        <Text step="s" tone="secondary" role="status">{enabledCount} of {rows.length} companies on</Text>
      </div>
      <DataGrid entry
        label="Daily NAV companies"
        columns={columns}
        maxHeight="65vh"
        head={
          <>
            <ColumnHeader tone="subtle">Company</ColumnHeader>
            <ColumnHeader tone="subtle">Enabled</ColumnHeader>
            <ColumnHeader tone="subtle">NAV day</ColumnHeader>
            {thresholds.map((t, i) => (
              <ColumnHeader
                key={t.key}
                tone="subtle"
                tooltip={t.help}
                mark={t.group === 'Secondary' ? 'positive' : t.group ? true : undefined}
                label={i === 0 || t.group !== thresholds[i - 1]?.group ? t.group : undefined}
              >
                {t.short}
              </ColumnHeader>
            ))}
            <ColumnHeader tone="subtle">Alexandria</ColumnHeader>
          </>
        }
      >
        {shown.map((c) => {
          const on = isOn(c);
          return (
            <Row key={c.id}>
              <RowHeader href={href(routes.company.dailyNavSettings(c.id))}>{c.name}</RowHeader>
              <Cell>
                <CheckboxItem
                  size="s"
                  checked={on}
                  aria-label={`Daily NAV enabled for ${c.name}`}
                  onChange={(e) => ed.update((d) => ({ ...d, enabled: { ...d.enabled, [c.id]: e.target.checked } }))}
                />
              </Cell>
              <Cell>
                {on ? <Chip size="s" styleVariant="positive">{NAV_DAY}</Chip> : <Text as="span" step="s" tone="tertiary">Off</Text>}
              </Cell>
              {thresholds.map((t) => {
                const k = `${c.id}:${t.key}`;
                const text = ed.data.values[k] ?? '';
                if (!on) return <GridValueCell key={t.key}>{'—'}</GridValueCell>;
                return (
                  <EditCell
                    key={t.key}
                    label={`${c.name} ${t.label}`}
                    value={text}
                    placeholder={t.inherit === 'Inherit' ? 'Inherit' : `${t.inherit} default`}
                    error={thresholdError(t.key, text) ?? null}
                    onCommit={(next) => ed.update((d) => ({ ...d, values: { ...d.values, [k]: next.trim() } }))}
                  />
                );
              })}
              <Cell>
                {linked.has(c.name) && <Chip size="s" styleVariant="positive">Linked</Chip>}
                <Button variant="tertiary" size="s" aria-label={`${linked.has(c.name) ? 'Change' : 'Set'} Alexandria profile for ${c.name}`} onClick={() => setLinking(c.name)}>{linked.has(c.name) ? 'Change' : 'Set'}</Button>
              </Cell>
            </Row>
          );
        })}
      </DataGrid>
      {shown.length === 0 && <Text step="s" tone="secondary">No companies match.</Text>}
    </FirmSettingsFrame>
  );
}
