import { useEffect, useState } from 'react';
import {
  AccordionItem, Alert, Button, Cell, ColumnHeader, ConfirmationDialog, CopyField, DataGrid, Heading, Icon, Input, Label,
  Overline, RepeatableRow, Row, Select, Switch, Text, Tooltip, color, icons, radius, space,
} from '@scalar/design-system';
import type { ScreenProps } from '../../types.js';
import { FirmSettingsFrame, SectionRule, SidePanel, TwoColumn, touch, useTabEditor } from './FirmSettingsFrame.js';
import { formatDateTime } from '../../domain/index.js';
import { useUndoToast } from '../../shell/UndoToast.js';
import { firmRoles, scim } from './data.js';

interface Mapping { id: number; group: string; role: string }
interface Token { value: string; created: string }

const nowIso = () => { const d = new Date(); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
const newToken = (): Token => ({ value: `scim_${Math.random().toString(36).slice(2, 8)}${Math.random().toString(36).slice(2, 20)}`, created: nowIso() });

const initial = (added: boolean): Mapping[] => [
  ...scim.mappings.map((m, i) => ({ id: i, ...m })),
  ...(added ? [{ id: 99, group: '', role: 'Analyst' }] : []),
];

export function Scim({ state }: ScreenProps) {
  const ed = useTabEditor(state === 'mapping-added');
  const [rows, setRows] = useState<Mapping[]>(() => initial(state === 'mapping-added'));
  const [enabled, setEnabled] = useState(true);
  const [token, setToken] = useState<Token | null>({ value: scim.token, created: scim.tokenCreated });
  const [revoked, setRevoked] = useState(scim.revoked);
  /** The full token is shown once, right after it is generated. */
  const [fresh, setFresh] = useState(false);
  const [confirm, setConfirm] = useState<'rotate' | 'revoke' | null>(null);
  const undo = useUndoToast();
  const retire = (t: Token) => setRevoked((rs) => [{ prefix: t.value.slice(0, 10), created: t.created, revoked: nowIso() }, ...rs]);
  const doRevoke = () => { if (token) retire(token); setToken(null); setFresh(false); setConfirm(null); };
  const doRotate = () => { if (token) retire(token); setToken(newToken()); setFresh(true); setConfirm(null); };
  useEffect(() => setRows(initial(state === 'mapping-added')), [state]);

  const update = (id: number, patch: Partial<Mapping>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));


  const names = rows.map((r) => r.group.trim().toLowerCase()).filter(Boolean);
  const dupes = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
  const mappingError = dupes.length ? `Each group can map to one role. Duplicate: ${dupes.join(', ')}.` : undefined;

  return (
    <FirmSettingsFrame tab="scim" editor={ed} overlay={undo.viewport}>
      <TwoColumn
        left={
          <>
            <Heading level={2} step="l">SCIM Configuration</Heading>
            <div style={{ display: 'flex', flexDirection: 'column', gap: space.s }}>
              <Label step="l" weight="semiBold" as="span">SCIM endpoints base</Label>
              <div style={{ width: '100%', maxWidth: '40rem' }}>
                <CopyField label="SCIM endpoints base" value={scim.endpoint} />
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: space.xs }}>
              <Text step="s" tone="secondary">
                Automates user provisioning and deprovisioning based on your Identity Provider groups. Turning it off pauses both.
              </Text>
              <Switch checked={enabled} onChange={(e) => setEnabled(e.target.checked)}>SCIM provisioning</Switch>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: space.xs }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: space.xs }}>
                <Label step="l" weight="semiBold" as="span">Group Mapping</Label>
                <Tooltip content="Each Identity Provider group is provisioned with the Scalar role it maps to.">
                  <button type="button" aria-label="About group mapping" style={{ display: 'inline-flex', background: 'none', border: 0, padding: 0, cursor: 'help' }}>
                    <Icon size="s" tone="secondary"><icons.Help /></Icon>
                  </button>
                </Tooltip>
              </div>
              <Text step="s" tone="secondary">Map your Identity Provider groups to our application roles.</Text>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: space.s }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: space['3xl'], paddingRight: space['3xl'] }}>
                <Overline>Group name</Overline>
                <Overline>Internal role</Overline>
              </div>
              {rows.map((r) => (
                <RepeatableRow key={r.id} removeLabel={`Remove ${r.group || 'new'} mapping`} onRemove={() => { const at = rows.indexOf(r); setRows((rs) => rs.filter((x) => x.id !== r.id)); touch(ed); undo.notify('Mapping removed', () => { setRows((rs) => { const n = [...rs]; n.splice(Math.min(at, n.length), 0, r); return n; }); touch(ed); }); }}>
                  <Input aria-label="Group name" placeholder="e.g. Admins" state={dupes.includes(r.group.trim().toLowerCase()) ? 'error' : 'default'} value={r.group} onChange={(e) => update(r.id, { group: e.target.value })} />
                  <span style={{ flex: '0 0 auto', display: 'inline-flex' }} aria-hidden>
                    <Icon size="s" tone="secondary"><icons.ArrowForward /></Icon>
                  </span>
                  <Select aria-label={`Internal role for ${r.group || 'new group'}`} value={r.role} onChange={(e) => update(r.id, { role: e.target.value })}>
                    {firmRoles.map((x) => <option key={x}>{x}</option>)}
                  </Select>
                </RepeatableRow>
              ))}
              {mappingError && <Text step="s" tone="negative" role="alert">{mappingError}</Text>}
              <SectionRule />
              <div>
                <Button
                  variant="tertiary"
                  leadingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>}
                  onClick={() => { setRows((rs) => [...rs, { id: Date.now(), group: '', role: 'Analyst' }]); touch(ed); }}
                >
                  Add mapping
                </Button>
              </div>
            </div>
          </>
        }
        right={
          <SidePanel label="SCIM Token Management">
            <Heading level={2} step="m">SCIM Token Management</Heading>
            {token ? (
              <>
                {fresh && <Alert tone="warning">Copy this token now. It is shown in full only once; afterwards only its prefix is visible.</Alert>}
                <div style={{ display: 'flex', alignItems: 'center', gap: space.m }}>
                  <CopyField label="SCIM token" value={token.value} secret={!fresh} revealPrefix={10} />
                  <Button variant="tertiary" onClick={() => setConfirm('rotate')}>Rotate</Button>
                  <Button variant="tertiary" tone="negative" onClick={() => setConfirm('revoke')}>Revoke</Button>
                </div>
                <Text step="s" tone="tertiary">Created at: {formatDateTime(token.created)}</Text>
              </>
            ) : (
              <>
                <Text step="s" tone="secondary">There is no active token. Your identity provider cannot provision users until you generate one.</Text>
                <div>
                  <Button variant="primary" onClick={() => { setToken(newToken()); setFresh(true); }}>Generate new token</Button>
                </div>
              </>
            )}
            <div style={{ border: `1px solid ${color.stroke.subtle}`, borderRadius: radius.s }}>
              <AccordionItem title="Revoked Tokens" defaultOpen>
                <DataGrid reading
                  label="Revoked tokens"
                  head={
                    <>
                      <ColumnHeader grow={2}>Token Prefix</ColumnHeader>
                      <ColumnHeader>Created At</ColumnHeader>
                      <ColumnHeader>Revoked At</ColumnHeader>
                    </>
                  }
                >
                  {revoked.map((t) => (
                    <Row key={t.prefix}>
                      <Cell>{t.prefix}</Cell>
                      <Cell>{formatDateTime(t.created)}</Cell>
                      <Cell>{formatDateTime(t.revoked)}</Cell>
                    </Row>
                  ))}
                </DataGrid>
              </AccordionItem>
            </div>
            <ConfirmationDialog
              open={confirm === 'rotate'}
              destructive
              title="Rotate the SCIM token?"
              confirmLabel="Rotate token"
              onCancel={() => setConfirm(null)}
              onConfirm={doRotate}
            >
              A new token is generated and the current one stops working immediately. Update your identity provider with the new token or provisioning will fail.
            </ConfirmationDialog>
            <ConfirmationDialog
              open={confirm === 'revoke'}
              destructive
              title="Revoke the SCIM token?"
              confirmLabel="Revoke token"
              onCancel={() => setConfirm(null)}
              onConfirm={doRevoke}
            >
              The token stops working immediately and provisioning pauses until you generate a new one.
            </ConfirmationDialog>
          </SidePanel>
        }
      />
    </FirmSettingsFrame>
  );
}
