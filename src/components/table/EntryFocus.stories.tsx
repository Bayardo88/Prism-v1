import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { DataGrid } from './DataGrid.js';
import { ColumnHeader } from './ColumnHeader.js';
import { Row } from './Row.js';
import { RowLabelCell, GridValueCell } from '../grid-patterns/index.js';
import { InlineEdit } from '../form-patterns/Pickers.js';
import { Button } from '../button/Button.js';
import { Icon } from '../icon/Icon.js';
import { Add } from '../icon/material.js';
import { space } from '../../tokens/index.js';

/**
 * **Focus ring** — the contextual cue of Data Entry Style. When the user creates a row or a column, a brand-blue outline draws
 * itself around it (`Row pending` / `ColumnHeader pending`), resting with a faint tint until the data it needs is in. When the last
 * required cell is filled the outline erases itself the way it was drawn — the task is done.
 *
 * Try it: **Add column**, name it, then fill its two cells; **Add row**, name it and fill every cell. With reduced motion the ring
 * fades in and disappears instead of drawing.
 */
const meta = {
  title: 'Data/Data Entry Style/Focus Ring',
  tags: ['autodocs'],
  decorators: [(Story) => <div style={{ width: '100%', maxWidth: '900px', minWidth: 0 }}><Story /></div>],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

interface Col { id: string; name: string; cells: Record<string, string> }
interface Line { id: string; label: string }

const isNew = (id: string) => id.startsWith('new-');
let seq = 0;
const uid = (p: string) => `${p}${++seq}`;

export const NewRowAndColumn: Story = {
  render: function Render() {
    const [cols, setCols] = useState<Col[]>([
      { id: 'c1', name: 'Common', cells: { r1: '88,888,888', r2: '$0.01' } },
      { id: 'c2', name: 'Series A', cells: { r1: '1,112,233', r2: '$1.00' } },
    ]);
    const [lines, setLines] = useState<Line[]>([{ id: 'r1', label: 'Shares Outstanding' }, { id: 'r2', label: 'Original Issue Price' }]);

    const setName = (id: string, name: string) => setCols((cur) => cur.map((c) => (c.id === id ? { ...c, name } : c)));
    const setCell = (id: string, line: string, v: string) => setCols((cur) => cur.map((c) => (c.id === id ? { ...c, cells: { ...c.cells, [line]: v } } : c)));
    const setLabel = (id: string, label: string) => setLines((cur) => cur.map((l) => (l.id === id ? { ...l, label } : l)));

    // A column is pending until its name and every cell are filled; a row until its label and every cell are filled.
    const colPending = (c: Col) => !c.name || lines.some((l) => !c.cells[l.id]);
    const linePending = (l: Line) => !l.label || cols.some((c) => !c.cells[l.id]);

    const addColumn = () => setCols((cur) => [...cur, { id: uid('new-c'), name: '', cells: {} }]);
    const addRow = () => setLines((cur) => [...cur, { id: uid('new-r'), label: '' }]);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: space.l, alignItems: 'stretch' }}>
        <div style={{ display: 'flex', gap: space.s }}>
          <Button variant="secondary" size="s" leadingIcon={<Icon size="s" tone="inherit"><Add /></Icon>} onClick={addColumn}>Add column</Button>
          <Button variant="secondary" size="s" leadingIcon={<Icon size="s" tone="inherit"><Add /></Icon>} onClick={addRow}>Add row</Button>
        </div>
        <DataGrid
          entry
          label="Cap table"
          columns={['minmax(max-content, 2fr)', ...cols.map(() => 'minmax(max-content, 1fr)')]}
          head={
            <>
              <ColumnHeader tone="subtle">Security Name</ColumnHeader>
              {cols.map((c) => (
                <ColumnHeader tone="subtle" numeric key={c.id} pending={isNew(c.id) && colPending(c)}>
                  {!isNew(c.id) ? c.name : <InlineEdit label="Security name" placeholder="Enter name" value={c.name} onCommit={(v) => setName(c.id, v)} />}
                </ColumnHeader>
              ))}
            </>
          }
        >
          {lines.map((l) => {
            const created = isNew(l.id);
            return (
              <Row key={l.id} aria-label={l.label || 'New row'} pending={created && linePending(l)}>
                {created
                  ? <RowLabelCell><InlineEdit label="Row name" placeholder="Enter name" value={l.label} onCommit={(v) => setLabel(l.id, v)} /></RowLabelCell>
                  : <RowLabelCell>{l.label}</RowLabelCell>}
                {cols.map((c) => (
                  <GridValueCell key={c.id} kind="editable">
                    {c.cells[l.id] !== undefined || isNew(c.id) || created
                      ? <InlineEdit label={`${c.name || 'New column'} ${l.label || 'new row'}`} placeholder="Enter data" value={c.cells[l.id] ?? ''} onCommit={(v) => setCell(c.id, l.id, v)} />
                      : c.cells[l.id]}
                  </GridValueCell>
                ))}
              </Row>
            );
          })}
        </DataGrid>
      </div>
    );
  },
};
