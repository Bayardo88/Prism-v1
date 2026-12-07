import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccordionItem, Button, Dropzone, FloatingLabelInput, FloatingLabelSelect, FormField, Heading, Icon, Input, Label, Link,
  NumberField, Overline, RepeatableRow, SelectMenu, SelectMenuOption, Text, Textarea, TimeField, VersionHistoryItem, icons, space,
} from '@scalar/design-system';
import type { ScreenProps } from '../../types.js';
import { href } from '../../router.js';
import { formatDateTime } from '../../domain/index.js';
import { useUndoToast } from '../../shell/UndoToast.js';
import { routes } from '../../routes.js';
import { FirmSettingsFrame, MenuAnchor, SectionRule, SidePanel, touch, useTabEditor } from './FirmSettingsFrame.js';
import { tradingMarkets } from './data.js';

function Section({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: space.m }}>
      <Heading level={2} step="m">{title}</Heading>
      {children}
    </section>
  );
}

const grid3 = { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: space.m } as const;

function Threshold({ label, value }: { label: string; value: number | '' }) {
  const [v, setV] = useState<number | ''>(value);
  return (
    <NumberField label={label} value={v} onChange={setV} suffix="%" min={0} max={100} />
  );
}

interface Recipient { id: number; email: string }

function RecipientList({ initial, placeholder, label }: { initial: Recipient[]; placeholder: string; label: string }) {
  const [rows, setRows] = useState(initial);
  const undo = useUndoToast();
  useEffect(() => setRows(initial), [initial]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: space.s, maxWidth: '28rem' }}>
      {undo.viewport}
      {rows.map((r) => (
        <RepeatableRow key={r.id} removeLabel={`Remove ${r.email || 'empty'} recipient`} onRemove={() => { const at = rows.indexOf(r); setRows((rs) => rs.filter((x) => x.id !== r.id)); undo.notify('Recipient removed', () => setRows((rs) => { const n = [...rs]; n.splice(Math.min(at, n.length), 0, r); return n; })); }}>
          <Input
            type="email"
            aria-label={label}
            placeholder={placeholder}
            value={r.email}
            onChange={(e) => setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, email: e.target.value } : x)))}
          />
        </RepeatableRow>
      ))}
      <div>
        <Button
          variant="tertiary"
          leadingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>}
          onClick={() => setRows((rs) => [...rs, { id: Date.now(), email: '' }])}
        >
          Add recipient
        </Button>
      </div>
    </div>
  );
}

const alertRecipients = (added: boolean): Recipient[] => [
  { id: 1, email: 'steven.hansen@scalar.io' },
  ...(added ? [{ id: 2, email: '' }] : []),
];
const noDelivery: Recipient[] = [{ id: 1, email: '' }];

export function DailyNavSettings({ state }: ScreenProps) {
  const [marketOpen, setMarketOpen] = useState(state === 'market-menu');
  const [market, setMarket] = useState(tradingMarkets[0]!);
  const ed = useTabEditor(state === 'recipient-added');
  const dirty = ed.dirty;
  const [short, setShort] = useState<number | ''>(1);
  const [long, setLong] = useState<number | ''>(5);
  const [port, setPort] = useState<number | ''>(22);
  const [sftpHost, setSftpHost] = useState('');
  const [sftpTest, setSftpTest] = useState<'idle' | 'testing' | 'ok'>('idle');
  const [recipients, setRecipients] = useState(() => alertRecipients(state === 'recipient-added'));
  useEffect(() => {
    setMarketOpen(state === 'market-menu');
    setRecipients(alertRecipients(state === 'recipient-added'));
  }, [state]);

  const marketRef = useRef<HTMLDivElement>(null);
  const recipientsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The Figma frames for these states are scrolled to the part they show.
    const target = state === 'market-menu' ? marketRef.current : state === 'recipient-added' ? recipientsRef.current : null;
    // Deferred: the app resets scroll to the top on navigation after this effect runs.
    if (!target) return;
    const t = window.setTimeout(() => window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - window.innerHeight / 4 }), 0);
    return () => window.clearTimeout(t);
  }, [state]);

  const windowError = short !== '' && long !== '' && short >= long;

  return (
    <FirmSettingsFrame tab="dailyNav" editor={ed}>
      <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: space.xl, alignItems: 'start' }}>
        <div
          style={{ display: 'flex', flexDirection: 'column', gap: space.xl, minWidth: 0 }}
          onClickCapture={(e) => { if ((e.target as HTMLElement).closest('button')) touch(ed); }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: space.xs }}>
            <Heading level={1} step="l">Daily NAV Settings</Heading>
            <div><Link size="s" href={href(routes.intelligence.dailyNav)}>View Daily NAV</Link></div>
          </div>

          <Section title="Default Alert Thresholds">
            <Text step="s" tone="secondary">
              The defaults can be superseded at a company level. If no threshold is set at the company level, these defaults will be used.
            </Text>
            <Text step="s" tone="secondary">
              Trading days each change window looks back, from 1 to 31. Short must be less than long.
            </Text>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: space.m }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: space.xs }}>
                <NumberField
                  label="Short Window (trading days)"
                  value={short}
                  onChange={setShort}
                  min={1}
                  max={31}
                  unitLabel="trading days"
                  state={windowError ? 'error' : 'default'}
                  aria-describedby={windowError ? 'short-window-error' : undefined}
                />
                {windowError && (
                  <Text id="short-window-error" role="alert" step="s" tone="negative">Make the short window smaller than the long window.</Text>
                )}
              </div>
              <NumberField label="Long Window (trading days)" value={long} onChange={setLong} min={1} max={31} unitLabel="trading days" state={windowError ? 'error' : 'default'} />
            </div>
            <Overline>Capital IQ</Overline>
            <div style={grid3}>
              <Threshold label="1 Trading Day Δ" value={1} />
              <Threshold label="5 Trading Days Δ" value={5} />
              <Threshold label="Since Last Valuation Δ" value={5} />
            </div>
            <Overline>Secondary Transaction</Overline>
            <div style={grid3}>
              <Threshold label="1 Trading Day Δ" value={1} />
              <Threshold label="5 Trading Days Δ" value={5} />
              <Threshold label="Since Last Valuation Δ" value={5} />
              <Threshold label="% Change from Mark" value="" />
            </div>
          </Section>
          <SectionRule />

          <Section title="Trading Market">
            <Text step="s" tone="secondary">The market calendar and close time that define each NAV day.</Text>
            <AccordionItem title="How the NAV day and config changes work">
              <div style={{ display: 'flex', flexDirection: 'column', gap: space.s, paddingBottom: space.s }}>
              <Text step="s" tone="secondary">
                The market whose trading calendar defines the NAV day. Its market close is when market data is read up to, and allocations finalized by then are the ones included in that day's report. Trading holidays are not NAV days, and early closes are handled automatically. Each day uses the market that was in effect on that date.
              </Text>
              <Text step="s" tone="secondary" as="p" style={{ fontStyle: 'italic', margin: 0 }}>
                This sets the day's timing only. It does not affect which public comps are tracked or where their prices come from — those are set per company in Daily Monitoring.
              </Text>
              <Text step="s" tone="secondary">
                Config changes apply to the next NAV day automatically. Saving also offers to apply them to the day currently in progress, and you can apply later from the Apply action on the open version in Version History; a day that has already closed or been finalized can never be changed.
              </Text>
              </div>
            </AccordionItem>
            <div ref={marketRef} style={{ position: 'relative', maxWidth: '36rem' }}>
              <FloatingLabelSelect
                label="Trading Market"
                value={market}
                onChange={(e) => setMarket(e.target.value)}
                onMouseDown={(e) => { e.preventDefault(); setMarketOpen((o) => !o); }}
                aria-expanded={marketOpen}
              >
                {tradingMarkets.map((m) => <option key={m}>{m}</option>)}
              </FloatingLabelSelect>
              {marketOpen && (
                <MenuAnchor width="120%">
                  <SelectMenu label="Trading Market">
                    {tradingMarkets.map((m) => (
                      <SelectMenuOption key={m} selected={m === market} active={m === market} onSelect={() => { setMarket(m); setMarketOpen(false); touch(ed); }}>
                        {m}
                      </SelectMenuOption>
                    ))}
                  </SelectMenu>
                </MenuAnchor>
              )}
            </div>
          </Section>
          <SectionRule />

          <Section title="Daily Alert Notification Recipients">
            <Text step="s" tone="secondary">
              These recipients receive the daily report at the clock time below, in the trading market's timezone (America/New_York) — not UTC and not your local timezone.
            </Text>
            <div style={{ maxWidth: '28rem' }}>
              <FormField label="Report send time (America/New_York)">
                <TimeField defaultValue="16:00" />
              </FormField>
            </div>
            <div ref={recipientsRef} style={{ display: 'flex', flexDirection: 'column', gap: space.s }}>
              <Label step="m" tone="secondary" as="span">Alert recipients</Label>
              <RecipientList initial={recipients} placeholder="e.g. alerts@firm.com" label="Alert recipient email" />
            </div>
          </Section>
          <SectionRule />

          <Section title="Report Template">
            <Text step="s" tone="secondary">
              Upload the firm's exact CSV template, then map every column to Daily NAV data or a hardcoded value. Column names, duplicates, and order are preserved in the generated report.
            </Text>
            <Dropzone
              accept=".csv"
              hint="CSV · 15 MB max file size"
              prompt={(browse) => <>Drop a CSV template or {browse('select a file')}</>}
              onFiles={() => touch(ed)}
            />
          </Section>
          <SectionRule />

          <Section title="Delivery">
            <Text step="s" tone="secondary">
              Delivery recipients are emailed the report when it is sent. If an SFTP host is configured, the report is also uploaded with key-based authentication.
            </Text>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: space.m }}>
              <FloatingLabelInput label="SFTP host" value={sftpHost} onChange={(e) => { setSftpHost(e.target.value); setSftpTest('idle'); }} />
              <div style={{ maxWidth: '28rem' }}>
                <NumberField label="Port" value={port} onChange={setPort} min={1} max={65535} unitLabel="port" />
              </div>
              <FloatingLabelInput label="Path" />
              <FloatingLabelInput label="Username" autoComplete="off" />
            </div>
            <FormField label="Private key" helperText="Paste the private key for key-based authentication. It is stored encrypted and never shown again.">
              <Textarea rows={4} autoComplete="off" spellCheck={false} aria-label="SFTP private key" placeholder="-----BEGIN OPENSSH PRIVATE KEY-----" />
            </FormField>
            <div style={{ display: 'flex', alignItems: 'center', gap: space.m }}>
              <Button variant="secondary" disabled={!sftpHost.trim() || sftpTest === 'testing'} onClick={() => { setSftpTest('testing'); window.setTimeout(() => setSftpTest('ok'), 700); }}>
                {sftpTest === 'testing' ? 'Testing…' : 'Test connection'}
              </Button>
              {!sftpHost.trim() && <Text step="s" tone="secondary">Enter an SFTP host to test it.</Text>}
              {sftpTest === 'ok' && <Text step="s" tone="positive" role="status">Connected to {sftpHost.trim()} on port {port || 22}.</Text>}
            </div>
            <Label step="m" tone="secondary" as="span">Delivery recipients</Label>
            <RecipientList initial={noDelivery} placeholder="e.g. delivery@firm.com" label="Delivery recipient email" />
          </Section>
        </div>

        <SidePanel label="Version History">
          <Heading level={2} step="m">Version History</Heading>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            <VersionHistoryItem
              current
              currentLabel="Current — today's NAV and the next"
              range={`${formatDateTime('2026-08-24T17:01:00')} — Present`}
              meta="Changed by Steven Hansen"
              action={<div style={{ display: 'flex', flexDirection: 'column', gap: space.xs }}><Button variant="secondary" disabled={!dirty}>Apply to open NAV day</Button>{!dirty && <Text step="s" tone="secondary">Change a setting to apply it to the open NAV day.</Text>}</div>}
            />
          </ul>
        </SidePanel>
      </div>
    </FirmSettingsFrame>
  );
}
