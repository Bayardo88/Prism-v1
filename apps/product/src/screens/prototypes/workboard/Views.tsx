/** Calendar (26:6269), Timeline (26:7123) and Leaderboard (26:8091) views of the Workboard. */
import { useState } from 'react';
import {
  Avatar, Cell, Chip, ColumnHeader, DataGrid, Heading, PeriodToolbar, Row, SegmentedControl, Text, WorkCalendar,
  WorkTimeline, color, formatIsoDate, radius, shiftIsoDate, space, type WorkCalendarView, type WorkflowTone,
} from '@scalar/design-system';
import { LEADERS, STEPS, TODAY, initialsOf, type WorkItem } from './data.js';
import { toneOf } from './parts.js';

interface ViewProps { items: WorkItem[]; tones: Record<string, WorkflowTone>; onOpen: (id: string) => void }
const open = (items: WorkItem[]) => items.filter((i) => i.step < STEPS.length);

const monthTitle = (iso: string) => new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(new Date(`${iso}T00:00`));
function shiftPeriod(iso: string, view: WorkCalendarView, by: number) {
  if (view === 'week') return shiftIsoDate(iso, by * 7);
  const [y, mo] = iso.split('-').map(Number);
  const d = new Date(y ?? 2026, (mo ?? 1) - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function CalendarView({ items, tones, onOpen }: ViewProps) {
  const [view, setView] = useState<WorkCalendarView>('month');
  const [date, setDate] = useState(TODAY);
  return (
    <>
      <PeriodToolbar
        title={view === 'month' ? monthTitle(date) : `Week of ${formatIsoDate(date).slice(0, 5)}`}
        onToday={() => setDate(TODAY)}
        onPrevious={() => setDate(shiftPeriod(date, view, -1))}
        onNext={() => setDate(shiftPeriod(date, view, 1))}
        previousLabel={view === 'month' ? 'Previous month' : 'Previous week'}
        nextLabel={view === 'month' ? 'Next month' : 'Next week'}
        views={[{ value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }]}
        view={view}
        onViewChange={(v) => { setView(v); setDate(TODAY); }}
        viewLabel="Calendar range"
      />
      <WorkCalendar
        label="Next steps by due date"
        view={view}
        date={date}
        today={TODAY}
        maxPerDay={view === 'month' ? 3 : undefined}
        onShowMore={(iso) => { setView('week'); setDate(iso); }}
        onEventClick={(e) => onOpen(e.id)}
        events={open(items).map((i) => {
          const s = STEPS[i.step]!;
          return { id: i.id, date: i.due, label: s.label, tone: toneOf(s.label, tones, s.tone) };
        })}
      />
    </>
  );
}

export function TimelineView({ items, tones, onOpen }: ViewProps) {
  const [range, setRange] = useState<'week' | 'month' | 'quarter'>('week');
  const [start, setStart] = useState(shiftIsoDate(TODAY, -9));
  const days = { week: 35, month: 63, quarter: 91 }[range];
  return (
    <>
      <PeriodToolbar
        title={`${formatIsoDate(start).slice(0, 5)} – ${formatIsoDate(shiftIsoDate(start, days - 1)).slice(0, 5)}`}
        onToday={() => setStart(shiftIsoDate(TODAY, -9))}
        onPrevious={() => setStart(shiftIsoDate(start, -7))}
        onNext={() => setStart(shiftIsoDate(start, 7))}
        previousLabel="Previous week"
        nextLabel="Next week"
        views={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'quarter', label: 'Quarter' }]}
        view={range}
        onViewChange={setRange}
        viewLabel="Timeline range"
      />
      <WorkTimeline
        label="Next steps timeline"
        start={start}
        days={days}
        today={TODAY}
        onItemClick={(t) => onOpen(t.id)}
        items={open(items).map((i) => {
          const s = STEPS[i.step]!;
          return { id: i.id, name: i.company, start: shiftIsoDate(i.due, -(3 + (i.step % 5) * 2)), end: i.due, label: s.label, tone: toneOf(s.label, tones, s.tone) };
        })}
      />
    </>
  );
}

const podium = ['Top performer', 'On the podium', 'On the podium'];
export function Leaderboard() {
  const [range, setRange] = useState('week');
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.m }}>
        <div>
          <Heading level={2} step="l">Leaderboard</Heading>
          <Text step="s" tone="secondary">Valuations delivered, on-time rate and open overdue steps per team member.</Text>
        </div>
        <SegmentedControl
          label="Leaderboard range"
          value={range}
          onChange={setRange}
          options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'quarter', label: 'Quarter' }]}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: space.m }}>
        {LEADERS.slice(0, 3).map((l, i) => (
          <div
            key={l.name}
            style={{
              display: 'flex', flexDirection: 'column', gap: space.s, padding: space.m, borderRadius: radius.l,
              background: i === 0 ? color.bg.brandSubtle : color.bg.surface, border: `1px solid ${i === 0 ? color.stroke.brand : color.stroke.subtle}`,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Heading level={3} step="l">#{l.rank}</Heading>
              <Chip size="s" styleVariant={i === 0 ? 'positive' : 'info'}>{podium[i]}</Chip>
            </div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: space.s }}>
              <Avatar size="m" initials={initialsOf(l.name)} />
              <Text step="l" weight="semiBold">{l.name}</Text>
            </span>
            <Text step="s" tone="secondary">{l.delivered} valuations delivered · {l.onTime}% on time</Text>
          </div>
        ))}
      </div>
      <DataGrid reading
        label="Leaderboard"
        columns={['80px', '240px', '180px', '150px', '170px', '170px', '150px']}
        head={(
          <>
            <ColumnHeader>Rank</ColumnHeader><ColumnHeader>Team member</ColumnHeader><ColumnHeader>Valuations delivered</ColumnHeader>
            <ColumnHeader>On-time rate</ColumnHeader><ColumnHeader>Avg. days to final</ColumnHeader><ColumnHeader>Models reviewed</ColumnHeader>
            <ColumnHeader>Overdue now</ColumnHeader>
          </>
        )}
      >
        {LEADERS.map((l) => (
          <Row key={l.name}>
            <Cell>{l.rank}</Cell>
            <Cell><span style={{ display: 'inline-flex', alignItems: 'center', gap: space.xs }}><Avatar size="xs" initials={initialsOf(l.name)} />{l.name}</span></Cell>
            <Cell numeric>{l.delivered}</Cell>
            <Cell numeric>{l.onTime}%</Cell>
            <Cell numeric>{l.days.toFixed(1)} d</Cell>
            <Cell numeric>{l.reviewed}</Cell>
            <Cell>{l.overdue === 0 ? <Chip size="s" styleVariant="positive">None</Chip> : <Chip size="s" styleVariant="negative">{l.overdue} overdue</Chip>}</Cell>
          </Row>
        ))}
      </DataGrid>
    </>
  );
}
