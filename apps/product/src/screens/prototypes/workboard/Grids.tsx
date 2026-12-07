/**
 * The four Workboard grids: Current Valuations (8:6642), Past Valuations
 * (25:4931), Operations (25:6359) and Models (25:8079). Every one is a
 * `DataGrid` on `ColumnHeader` with every row shown (R15, R16).
 */
import { useState } from 'react';
import { Cell, ColumnHeader, DataGrid, Row, RowHeader, Chip, Text, color, radius, space, type WorkflowTone } from '@scalar/design-system';
import { AddColumn } from '../../../shell/AddColumn.js';
import { usd } from '../../../data/fixtures.js';
import { STEPS, TODAY, usDate, type WorkItem } from './data.js';
import { DueCell, FlagChip, ModelChip, NextStepCell, Person, StageChip, dash } from './parts.js';

interface GridProps {
  items: WorkItem[];
  tones: Record<string, WorkflowTone>;
  update: (id: string, patch: Partial<WorkItem>) => void;
  onOpen: (id: string) => void;
}

const money = (n: number) => usd.format(n);
const H = ColumnHeader;

export function CurrentGrid({ items, tones, update, onOpen }: GridProps) {
  const [adding, setAdding] = useState(false);
  return (
    <DataGrid reading
      label="Current valuations"
      columns={['220px', '260px', '150px', '150px', '160px', '180px', '180px', '130px', '130px', '130px', '130px', '130px', '140px', '160px']}
      head={(
        <>
          <H>Company Name</H><H>Actions</H><H>Due Date</H><H>Deal Name</H><H>Notes</H><H>Other Consultant</H>
          <H>Engagement Manager</H><H>Valuation Date</H><H>Creation Date</H><H>Deal</H><H>Deal Due</H><H>Valuation Fee</H><H>Deal Stage</H>
          <AddColumn label="Add Column" open={adding} onClick={() => setAdding((a) => !a)} />
        </>
      )}
    >
      {items.map((w) => (
        <Row key={w.id}>
          <RowHeader onClick={() => onOpen(w.id)}>{w.company}</RowHeader>
          <Cell><NextStepCell item={w} tones={tones} update={update} onOpen={onOpen} /></Cell>
          <DueCell item={w} update={update} />
          <Cell>{w.dealName}</Cell>
          <Cell>{w.note}</Cell>
          <Cell><Person name={w.consultant} /></Cell>
          <Cell><Person name={w.manager} /></Cell>
          <Cell>{usDate(w.valuationDate)}</Cell>
          <Cell>{usDate(w.created)}</Cell>
          <Cell numeric>{money(w.deal)}</Cell>
          <Cell numeric>{money(w.dealDue)}</Cell>
          <Cell numeric>{money(w.fee)}</Cell>
          <Cell><StageChip stage={w.dealStage} /></Cell>
          <Cell>{null}</Cell>
        </Row>
      ))}
    </DataGrid>
  );
}

export function PastGrid({ items, onOpen }: Pick<GridProps, 'items' | 'onOpen'>) {
  return (
    <DataGrid reading
      label="Past valuations"
      columns={['240px', '150px', '160px', '150px', '150px', '200px', '200px', '140px', '140px']}
      head={(
        <>
          <H>Company Name</H><H>Model Status</H><H>Deal Stage</H><H>Valuation Date</H><H>Final Sent</H>
          <H>Engagement Manager</H><H>Other Consultant</H><H>Valuation Fee</H><H>Deal</H>
        </>
      )}
    >
      {items.map((w) => (
        <Row key={w.id}>
          <RowHeader onClick={() => onOpen(w.id)}>{w.company}</RowHeader>
          <Cell><ModelChip status={w.modelStatus} /></Cell>
          <Cell><StageChip stage={w.dealStage} /></Cell>
          <Cell>{usDate(w.valuationDate)}</Cell>
          <Cell>{usDate(w.finalSent)}</Cell>
          <Cell><Person name={w.manager} /></Cell>
          <Cell><Person name={w.consultant} /></Cell>
          <Cell numeric>{money(w.fee)}</Cell>
          <Cell numeric>{money(w.fee * 2 - 400)}</Cell>
        </Row>
      ))}
    </DataGrid>
  );
}

/** One of the four counters above the Operations grid. */
function Counter({ label, value, tag, tone }: { label: string; value: number; tag: string; tone: 'warning' | 'info' | 'negative' }) {
  return (
    <div style={{ flex: '1 1 0', minWidth: 0, background: color.bg.subtle, borderRadius: radius.l, padding: space.m, display: 'flex', flexDirection: 'column', gap: space.xs }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: space.s }}>
        <Text step="m" tone="secondary">{label}</Text>
        <Chip size="s" styleVariant={tone}>{tag}</Chip>
      </div>
      <Text step="xl" weight="semiBold">{value}</Text>
    </div>
  );
}

export function OperationsGrid({ items, tones, update, onOpen }: GridProps) {
  const unassigned = items.filter((w) => STEPS[w.step]?.label.startsWith('Assign Model')).length;
  const waitingOnClient = items.filter((w) => w.waitingOn === 'Client docs').length;
  const inReview = items.filter((w) => w.modelStatus === 'Review').length;
  const overdue = items.filter((w) => w.step < STEPS.length && w.due < TODAY).length;
  return (
    <>
      <div style={{ display: 'flex', gap: space.m }}>
        <Counter label="Unassigned models" value={unassigned} tag="Waiting" tone="warning" />
        <Counter label="Waiting on client" value={waitingOnClient} tag="Waiting" tone="warning" />
        <Counter label="In review" value={inReview} tag="On track" tone="info" />
        <Counter label="Overdue next steps" value={overdue} tag="Action needed" tone="negative" />
      </div>
      <DataGrid reading
        label="Operations"
        columns={['240px', '260px', '150px', '150px', '180px', '180px', '150px', '120px']}
        head={<><H>Company Name</H><H>Next step</H><H>Due Date</H><H>Model Status</H><H>Preparer</H><H>Reviewer</H><H>Waiting on</H><H>Flags</H></>}
      >
        {items.map((w) => (
          <Row key={w.id}>
            <RowHeader onClick={() => onOpen(w.id)}>{w.company}</RowHeader>
            <Cell><NextStepCell item={w} tones={tones} update={update} onOpen={onOpen} /></Cell>
            <DueCell item={w} update={update} />
            <Cell><ModelChip status={w.modelStatus} /></Cell>
            <Cell><Person name={w.preparer} /></Cell>
            <Cell><Person name={w.reviewer} /></Cell>
            <Cell>{w.waitingOn === '—' ? dash : w.waitingOn}</Cell>
            <Cell>{w.rush ? <FlagChip on label="Rush" tone="negative" /> : <FlagChip on={w.waiting} label="Waiting" tone="warning" />}</Cell>
          </Row>
        ))}
      </DataGrid>
    </>
  );
}

export function ModelsGrid({ items, update, onOpen }: Pick<GridProps, 'items' | 'update' | 'onOpen'>) {
  return (
    <DataGrid reading
      label="Models"
      columns={['240px', '160px', '100px', '190px', '190px', '170px', '110px', '110px', '150px', '140px']}
      head={(
        <>
          <H>Company Name</H><H>Model Status</H><H>Team</H><H>Preparer</H><H>Reviewer</H><H>Supporting Due Date</H>
          <H>Waiting</H><H>Rush</H><H>Last Updated</H><H>Valuation Fee</H>
        </>
      )}
    >
      {items.map((w) => (
        <Row key={w.id}>
          <RowHeader onClick={() => onOpen(w.id)}>{w.company}</RowHeader>
          <Cell><ModelChip status={w.modelStatus} /></Cell>
          <Cell><Chip size="s" styleVariant={w.team === 'ARG' ? 'ai' : 'info'}>{w.team}</Chip></Cell>
          <Cell><Person name={w.preparer} /></Cell>
          <Cell><Person name={w.reviewer} /></Cell>
          <Cell>{usDate(w.due)}</Cell>
          <Cell><FlagChip on={w.waiting} label="Waiting" tone="warning" /></Cell>
          <Cell>
            <button type="button" aria-pressed={w.rush} aria-label={`Rush ${w.company}`} onClick={() => update(w.id, { rush: !w.rush })} style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }}>
              <FlagChip on={w.rush} label="Rush" tone="negative" />
            </button>
          </Cell>
          <Cell>{usDate(w.created)}</Cell>
          <Cell numeric>{money(w.fee)}</Cell>
        </Row>
      ))}
    </DataGrid>
  );
}
