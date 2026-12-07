/**
 * Workboard — the Workboard tool, built from the workboard-v2 file
 * (Figma mZ0cFiczRr3UCglYIO6Ot0, page "Workboard — Screens v2").
 *
 * Tier 1  Primary Menu: Workboard · Companies (the Tool switch is the way in).
 * Tier 2  Current Valuations · Past Valuations · Operations · Models · Assignments, user selector at the right.
 * Tier 3  the saved view ("Default" ⋮ +), the view tools (Calendar · Grid · Timeline · Settings · Leaderboard)
 *         and "Total Valuations: N".
 *
 * A row, calendar entry or timeline bar opens the Valuation dialog; its Actions button opens the Actions panel.
 *
 * Prototype (proto:workboard): no frames in the full-product Figma file.
 */
import { useState } from 'react';
import {
  ButtonIcon, CompanyInfo, Icon, SecondaryMenu, SecondaryMenuItem, TertiaryMenuItem, Text, icons, space, type WorkflowTone,
} from '@scalar/design-system';
import type { ScreenProps } from '../../../types.js';
import { PageTemplate } from '../../../shell/PageTemplate.js';
import { PageBody } from '../../../shell/AppFrame.js';
import { companyByName } from '../../../data/fixtures.js';
import { useRequestsWorkspace, type RequestsWorkspace } from '../../p10-company-documents/Requests.js';
import { href } from '../../../router.js';
import { routes } from '../../../routes.js';
import { FilterSelect } from '../../p05-documents/parts.js';
import { PAST_ITEMS, TEAM, WORK_ITEMS, type WorkItem } from './data.js';
import { CurrentGrid, ModelsGrid, OperationsGrid, PastGrid } from './Grids.js';
import { CalendarView, Leaderboard, TimelineView } from './Views.js';
import { Assignments } from './Assignments.js';
import { DEFAULT_TONES, SettingsModal } from './SettingsModal.js';
import { ValuationDetail } from './ValuationDetail.js';

export type Tab = 'current' | 'past' | 'operations' | 'models' | 'assignments';
type View = 'calendar' | 'grid' | 'timeline' | 'leaderboard';

const TABS: { key: Tab; label: string }[] = [
  { key: 'current', label: 'Current Valuations' },
  { key: 'past', label: 'Past Valuations' },
  { key: 'operations', label: 'Operations' },
  { key: 'models', label: 'Models' },
  { key: 'assignments', label: 'Assignments' },
];
const TOOLS: { key: View | 'settings'; label: string; icon: JSX.Element }[] = [
  { key: 'calendar', label: 'Calendar view', icon: <icons.CalendarMonth /> },
  { key: 'grid', label: 'Grid view', icon: <icons.TableRows /> },
  { key: 'timeline', label: 'Timeline view', icon: <icons.Timeline /> },
  { key: 'settings', label: 'Workboard settings', icon: <icons.Settings /> },
  { key: 'leaderboard', label: 'Leaderboard', icon: <icons.Leaderboard /> },
];

export function Workboard({ tab, state }: { tab: Tab; state: string }) {
  const [view, setView] = useState<View>(state === 'calendar' ? 'calendar' : state === 'timeline' ? 'timeline' : state === 'leaderboard' ? 'leaderboard' : 'grid');
  const [items, setItems] = useState<WorkItem[]>(WORK_ITEMS);
  const [tones, setTones] = useState<Record<string, WorkflowTone>>(DEFAULT_TONES);
  const [settings, setSettings] = useState(state === 'settings');
  const [openId, setOpenId] = useState<string | undefined>(state === 'valuation' || state === 'actions' ? WORK_ITEMS[2]?.id : undefined);
  const [user, setUser] = useState('all');
  // The onboarding tab sits next to Default until it is closed; Default stays the saved view.
  const [onboarding, setOnboarding] = useState<string | null>(null);
  const [onOnboardingTab, setOnOnboardingTab] = useState(false);
  const startOnboarding = (company: string) => { setOnboarding(company); setOnOnboardingTab(true); };
  const closeOnboarding = () => { setOnboarding(null); setOnOnboardingTab(false); };
  const update = (id: string, patch: Partial<WorkItem>) => setItems((all) => all.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const mine = (w: WorkItem) => user === 'all' || w.manager === user || w.consultant === user || w.preparer === user;
  const shown = items.filter(mine);
  const past = PAST_ITEMS.filter(mine);
  const open = items.find((i) => i.id === openId);
  const onOpen = (id: string) => setOpenId(id);
  const total = tab === 'past' ? past.length : shown.length;
  const showViews = tab !== 'assignments';

  const page = (w: RequestsWorkspace | null) => (
    <PageTemplate
      area="workboard"
      dock={false}
      header={(
        <CompanyInfo
          name={<span className="scalar-visually-hidden">Workboard</span>}
          end={(
            <FilterSelect
              label="User"
              value={user}
              onChange={setUser}
              options={[{ value: 'all', label: 'All users' }, ...TEAM.map((t) => ({ value: t, label: t }))]}
            />
          )}
        >
          <SecondaryMenu>
            {TABS.map((t) => (
              <SecondaryMenuItem key={t.key} current={t.key === tab} href={href(routes.workboard[t.key])}>{t.label}</SecondaryMenuItem>
            ))}
          </SecondaryMenu>
        </CompanyInfo>
      )}
      subNav={(
        <>
          <TertiaryMenuItem current={!onOnboardingTab} menu={!onOnboardingTab} onMenuClick={() => undefined} onClick={() => setOnOnboardingTab(false)}>Default</TertiaryMenuItem>
          {onboarding && (
            <>
              <TertiaryMenuItem current={onOnboardingTab} menu={false} onClick={() => setOnOnboardingTab(true)}>{`Onboarding · ${onboarding}`}</TertiaryMenuItem>
              <ButtonIcon variant="tertiary" size="xs" label={`Close the ${onboarding} onboarding tab`} onClick={closeOnboarding} icon={<Icon size="s" tone="inherit"><icons.Close /></Icon>} />
            </>
          )}
        </>
      )}
      subNavAdd={() => undefined}
      subNavEnd={(
        <>
          {!w && showViews && TOOLS.map((t) => (
            <ButtonIcon
              key={t.key}
              variant={t.key === view ? 'secondary' : 'tertiary'}
              size="xs"
              label={t.label}
              aria-pressed={t.key === 'settings' ? settings : t.key === view}
              onClick={() => (t.key === 'settings' ? setSettings(true) : setView(t.key))}
              icon={<Icon size="s" tone="inherit">{t.icon}</Icon>}
            />
          ))}
          {w ? <>{w.tools}{w.actions}</> : <Text step="s" tone="secondary">Total Valuations: {total}</Text>}
        </>
      )}
      overlay={(
        <>
          {open && <ValuationDetail key={open.id} item={open} actionsOpen={state === 'actions'} noModel={state === 'valuation' || state === 'actions'} unstarted={state === 'valuation' || state === 'actions'} onProgress={(step) => update(open.id, { step })} onStartOnboarding={startOnboarding} onClose={() => setOpenId(undefined)} />}
          {settings && <SettingsModal tones={tones} onSave={setTones} onClose={() => setSettings(false)} />}
          {w?.overlay}
        </>
      )}
    >
      {w ? <PageBody>{w.content}</PageBody> : (
      <PageBody gap={space.m}>
        {tab === 'assignments' ? <Assignments state={state} /> : view === 'calendar' ? (
          <CalendarView items={shown} tones={tones} onOpen={onOpen} />
        ) : view === 'timeline' ? (
          <TimelineView items={shown} tones={tones} onOpen={onOpen} />
        ) : view === 'leaderboard' ? (
          <Leaderboard />
        ) : tab === 'current' ? (
          <CurrentGrid items={shown} tones={tones} update={update} onOpen={onOpen} />
        ) : tab === 'past' ? (
          <PastGrid items={past} onOpen={onOpen} />
        ) : tab === 'operations' ? (
          <OperationsGrid items={shown} tones={tones} update={update} onOpen={onOpen} />
        ) : (
          <ModelsGrid items={shown} update={update} onOpen={onOpen} />
        )}
      </PageBody>
      )}
    </PageTemplate>
  );
  // The onboarding tab is the company's request list, in this page's own Tertiary Menu (no fourth bar).
  return onboarding && onOnboardingTab
    ? <RequestsHost companyId={companyByName(onboarding)?.id}>{page}</RequestsHost>
    : page(null);
}

function RequestsHost({ companyId, children }: { companyId: string | undefined; children: (w: RequestsWorkspace) => JSX.Element }) {
  return children(useRequestsWorkspace(companyId, 'default', { noPrototypePanel: true }));
}

export const CurrentValuations = ({ state }: ScreenProps) => <Workboard tab="current" state={state} />;
export const PastValuations = ({ state }: ScreenProps) => <Workboard tab="past" state={state} />;
export const Operations = ({ state }: ScreenProps) => <Workboard tab="operations" state={state} />;
export const Models = ({ state }: ScreenProps) => <Workboard tab="models" state={state} />;
export const AssignmentsTab = ({ state }: ScreenProps) => <Workboard tab="assignments" state={state} />;
