import { useState } from 'react';
import {
  AccordionItem, Button, ButtonIcon, Cell, ConfirmationDialog, DataGrid, ColumnHeader, GridValueCell, Icon, InlineEdit, InlinePicker, Row,
  RowLabelCell, SelectMenu, SelectMenuOption, Text, color, elevation, icons, radius, size, space,
} from '@scalar/design-system';
import type { ScreenProps } from '../../types.js';
import { AppFrame, scrollBody } from '../../shell/AppFrame.js';
import { PageHeader } from '../../shell/PageHeader.js';
import { useEditor } from '../../domain/index.js';
import { useUndoToast } from '../../shell/UndoToast.js';
import { initialGroups, versions, type CompGroup } from './data.js';

function VersionPicker() {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(versions[0]!);
  return (
    <>
      <InlinePicker label="Previous versions" secondary={v.version} open={open} onClick={() => setOpen((o) => !o)}>
        {v.date}
      </InlinePicker>
      {open && (
        <div style={{ position: 'absolute', top: '100%', right: 0, zIndex: 20 }}>
          <SelectMenu label="Previous versions">
            {versions.map((x) => (
              <SelectMenuOption key={x.version} selected={x.version === v.version} onSelect={() => { setV(x); setOpen(false); }}>
                {x.date} | {x.version}
              </SelectMenuOption>
            ))}
          </SelectMenu>
        </div>
      )}
    </>
  );
}

function GroupPanel({ group, onChange, onDelete }: {
  group: CompGroup;
  onChange: (g: CompGroup) => void;
  onDelete: () => void;
}) {
  const isPublic = group.kind === 'public';
  const kindLabel = isPublic ? 'Public Comp Group' : 'Transaction Comp Group';
  return (
    <section
      style={{
        background: color.bg.surface, border: `1px solid ${color.stroke.subtle}`, borderRadius: radius.s,
        boxShadow: elevation.raised,
      }}
    >
      <AccordionItem
        defaultOpen
        title={group.name
          ? <><Text as="span" step="m" weight="semiBold">{group.name}</Text><Text as="span" step="m" tone="secondary"> | {kindLabel} · {group.companies.length} {group.companies.length === 1 ? 'company' : 'companies'}</Text></>
          : <Text as="span" step="m" tone="secondary">{kindLabel}</Text>}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: space.xl, padding: `0 ${space.s} ${space.s}` }}>
          <div style={{ width: '100%', maxWidth: '36rem' }}>
            <DataGrid reading label={`${kindLabel} details`} columns={['minmax(max-content, 1fr)', 'minmax(max-content, 1fr)']}>
              <Row>
                <RowLabelCell type="subtotal">Name</RowLabelCell>
                <GridValueCell kind="editable">
                  <InlineEdit label="Comp group name" placeholder="Enter name" value={group.name} onCommit={(name) => onChange({ ...group, name })} />
                </GridValueCell>
              </Row>
              {isPublic && group.name && (
                <Row>
                  <RowLabelCell type="subtotal">Previous Versions</RowLabelCell>
                  <GridValueCell><VersionPicker /></GridValueCell>
                </Row>
              )}
            </DataGrid>
          </div>

          {isPublic && group.companies.length > 0 && (
            <div style={{ width: '100%', maxWidth: '36rem' }}>
              <DataGrid reading
                label={`${group.name} comparable companies`}
                head={
                  <>
                    <ColumnHeader grow={2}>Company</ColumnHeader>
                    <ColumnHeader>Symbol</ColumnHeader>
                    <ColumnHeader>Capital IQ ID</ColumnHeader>
                    <ColumnHeader width={size.target.minimum}><span className="scalar-visually-hidden">Actions</span></ColumnHeader>
                  </>
                }
              >
                {group.companies.map((c) => (
                  <Row key={c.ciq}>
                    <RowLabelCell>{c.name}</RowLabelCell>
                    <Cell>{c.symbol}</Cell>
                    <Cell>{c.ciq}</Cell>
                    <Cell style={{ justifyContent: 'flex-end' }}>
                      <ButtonIcon variant="tertiary" size="s" label={`Remove ${c.name} from ${group.name || 'this group'}`} icon={<Icon size="s" tone="inherit"><icons.Close /></Icon>} onClick={() => onChange({ ...group, companies: group.companies.filter((x) => x.ciq !== c.ciq) })} />
                    </Cell>
                  </Row>
                ))}
              </DataGrid>
            </div>
          )}

          <div style={{ display: 'flex', gap: space.l }}>
            <Button variant="secondary" leadingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>}>
              {isPublic ? 'Add comparable company' : 'Add comparable transaction'}
            </Button>
            <Button variant="secondary" tone="negative" leadingIcon={<Icon size="s" tone="inherit"><icons.Remove /></Icon>} onClick={onDelete}>
              Delete group
            </Button>
          </div>
        </div>
      </AccordionItem>
    </section>
  );
}

export function CompGroups({ state }: ScreenProps) {
  const ed = useEditor<CompGroup[]>(() => initialGroups(state));
  const groups = ed.data;
  const [deleting, setDeleting] = useState<string | null>(null);
  const undo = useUndoToast();

  const add = (kind: CompGroup['kind']) => {
    ed.update((gs) => [...gs, { id: `new-${Date.now()}`, kind, name: '', companies: [] }]);
  };

  return (
    <AppFrame
      area="settings"
      overlay={<>{ed.guard.dialog}
        <ConfirmationDialog
          open={deleting !== null}
          destructive
          title="Delete this comp group?"
          confirmLabel="Delete group"
          onCancel={() => setDeleting(null)}
          onConfirm={() => { ed.update((gs) => gs.filter((x) => x.id !== deleting)); setDeleting(null); }}
        >
          {(() => { const g = groups.find((x) => x.id === deleting); return g ? `${g.name || 'This group'} and its ${g.companies.length} comparable ${g.companies.length === 1 ? 'company' : 'companies'} are removed. Save to keep the change; leave without saving to restore it.` : ''; })()}
        </ConfirmationDialog>
        {undo.viewport}
      </>}
    >
      <PageHeader
        title="Comp Groups"
        actions={
          <>
            <Button variant="secondary" size="xs" leadingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>} onClick={() => add('public')}>Add public comp group</Button>
            <Button variant="secondary" size="xs" leadingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>} onClick={() => add('transaction')}>Add transaction comp group</Button>
            <Button variant="primary" tone="positive" size="xs" disabled={!ed.dirty || ed.saveState === 'saving'} onClick={() => ed.save()}>Save</Button>
          </>
        }
      />
      <main style={{ ...scrollBody, padding: space.l, display: 'flex', flexDirection: 'column', gap: space.xl }}>
        {groups.map((g) => (
          <GroupPanel
            key={g.id}
            group={g}
            onChange={(next) => {
              ed.update((gs) => gs.map((x) => (x.id === g.id ? next : x)));
              if (next.companies.length < g.companies.length) {
                undo.notify('Company removed', () => ed.update((gs) => gs.map((x) => (x.id === g.id ? { ...x, companies: g.companies } : x))));
              }
            }}
            onDelete={() => setDeleting(g.id)}
          />
        ))}
      </main>
    </AppFrame>
  );
}
