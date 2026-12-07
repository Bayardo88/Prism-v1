/**
 * Intelligence → Daily NAV: a daily mark for every company in the database
 * (every row in one grid, no pagination), set against its previous valuation, secondary-market
 * prices and public comps, with a report the team validates, previews,
 * finalizes and sends.
 */
import { useMemo, useRef, useState } from 'react';
import {
  Chip, ContextMenu, DataFreshness, DatePicker, Icon, MenuItem, Selector, SplitButton, TertiaryMenu,
  color, elevation, icons, radius, space, zIndex,
} from '@scalar/design-system';
import type { ScreenProps } from '../../types.js';
import { AppFrame, PageBody } from '../../shell/AppFrame.js';
import { routes } from '../../routes.js';
import { navigate } from '../../router.js';
import { PortfolioGrid, type GridRow } from './PortfolioGrid.js';
import { PortfolioHeader, useDismiss } from './chrome.js';
import { companyHref } from './cells.js';
import { NAV_FRAME, inFrameOrder, navColumns, navGroups, previousValuation } from './data.js';

const DASH = '—';
const usDate = (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;
const ORDER = inFrameOrder(NAV_FRAME);

export function DailyNav({ state }: ScreenProps) {
  const [reportMenu, setReportMenu] = useState(state === 'report-menu');
  const [actions, setActions] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useDismiss(menuRef, reportMenu, () => setReportMenu(false));
  const [reportDate, setReportDate] = useState(new Date(2026, 8, 22));
  const [dateOpen, setDateOpen] = useState(false);
  const dateRef = useRef<HTMLDivElement>(null);
  useDismiss(dateRef, dateOpen, () => setDateOpen(false));

  const rows: GridRow[] = useMemo(() => ORDER.map((c) => {
    const prev = previousValuation(c);
    return {
      id: c.id,
      label: c.name,
      href: companyHref(c, routes.company.dailyNavSettings),
      sortText: c.name,
      expandable: !!prev,
      values: {
        valDate: prev?.[0] ?? '', equity: prev?.[1] ?? '', pps: prev?.[2] ?? '',
        caplight: '', forge: '', zanbato: '', avg: '',
        vsMark: DASH, d1: DASH, d5: DASH, lastVal: DASH, closed: '',
        pc1: DASH, pc5: DASH, pcLast: DASH,
        status: (
          <Chip size="s" styleVariant="positive">
            <Icon size="xs" tone="positive"><icons.CheckCircle /></Icon> No Action Needed
          </Chip>
        ),
      },
    };
  }), []);

  return (
    <AppFrame area="intelligence">
      <PortfolioHeader
        title="Intelligence"
        tab="daily-nav"
        actionsOpen={actions}
        onActionsOpen={setActions}
        actions={
          <MenuItem icon={<Icon size="s"><icons.Settings /></Icon>} onClick={() => navigate(routes.firmSettings.dailyNav)}>Daily NAV settings</MenuItem>
        }
      />
      {/* Tier 3: the report's date, the freshness of the market data behind it, and the Report action. */}
      <TertiaryMenu
        label="Report"
        end={
          <>
            <div ref={dateRef} style={{ position: 'relative', display: 'flex' }}>
              <Selector
                surface="surface"
                label="Report date"
                value={usDate(reportDate)}
                icon="calendar"
                expanded={dateOpen}
                onClick={() => setDateOpen((o) => !o)}
              />
              {dateOpen && (
                <div
                  role="dialog"
                  aria-label="Report date"
                  style={{
                    position: 'absolute', top: '100%', right: 0, marginTop: space.xs, zIndex: zIndex.overlay,
                    padding: space.m, background: color.bg.surfaceRaised, borderRadius: radius.m, boxShadow: elevation.overlay,
                  }}
                >
                  <DatePicker value={reportDate} onChange={(d) => { setReportDate(d); setDateOpen(false); }} aria-label="Report date" />
                </div>
              )}
            </div>
            <div ref={menuRef} style={{ position: 'relative', display: 'flex' }}>
              <SplitButton
                size="xs"
                menuLabel="More report actions"
                menuOpen={reportMenu}
                onMenuToggle={() => setReportMenu((o) => !o)}
                menu={
                  <ContextMenu label="Report actions">
                    <MenuItem onClick={() => setReportMenu(false)}>Validate Report</MenuItem>
                    <MenuItem onClick={() => setReportMenu(false)}>Preview Report</MenuItem>
                    <MenuItem onClick={() => setReportMenu(false)}>Finalize Report</MenuItem>
                    <MenuItem onClick={() => setReportMenu(false)}>Send Report</MenuItem>
                  </ContextMenu>
                }
              >
                Report
              </SplitButton>
            </div>
          </>
        }
      >
        <DataFreshness onRefresh={() => undefined}>Market data as of Sep 22, 2026, 2:00 PM CST</DataFreshness>
      </TertiaryMenu>
      <PageBody gap={space.m}>
        <PortfolioGrid
          groupByMark
          label="Daily NAV"
          firstColumn="Company"
          columns={navColumns}
          groups={navGroups}
          rows={rows}
          scrollTo={state === 'default' ? undefined : 'caplight'}
        />
      </PageBody>
    </AppFrame>
  );
}
