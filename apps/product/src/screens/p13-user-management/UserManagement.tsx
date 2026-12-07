/**
 * User Management (Figma 13 · User Management). Left: the selected user's
 * profile, role and Edit/View permissions per fund and company. Right: every
 * firm user, filterable by email; a row's ⋯ opens the Row Action Toolbar
 * (Edit, Resend invite, Delete user). Reached from the avatar → user menu →
 * Firm Settings → User Management, or Global Search → "User Management".
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Button, ButtonIcon, Cell, ColumnHeader, ConfirmationDialog, DataGrid, FloatingLabelInput, Heading, Icon,
  MenuPanel, PermissionMatrix, PermissionMatrixRow, ProfileHeader, RoleSelector, Row, RowActionToolbar, SubmenuItem, Text,
  color, icons, size, space, zIndex,
} from '@scalar/design-system';
import type { ScreenProps } from '../../types.js';
import { AppFrame, PageBody } from '../../shell/AppFrame.js';
import { PageHeader } from '../../shell/PageHeader.js';
import { navigate } from '../../router.js';
import { routes } from '../../routes.js';
import { useEditor } from '../../domain/index.js';
import { ROLES, funds, permissionCompanies, users as seedUsers, type FirmUser, type Role } from './data.js';

type Access = { edit: boolean; view: boolean };
type Perms = Record<string, Access>;

const allAccess = (): Perms =>
  Object.fromEntries([...funds, ...permissionCompanies].map((k) => [k, { edit: true, view: true }]));

export function UserManagement({ state }: ScreenProps) {
  const analyst = state === 'analyst-row-actions';
  const [users, setUsers] = useState<FirmUser[]>(seedUsers);
  const [selected, setSelected] = useState(analyst ? 'scalar@spatical.com' : seedUsers[seedUsers.length - 1]!.email);
  const [actionsFor, setActionsFor] = useState<string | null>(analyst ? 'scalar@spatical.com' : null);
  const [roleOpen, setRoleOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [perms, setPerms] = useState<Record<string, Perms>>({});
  const ed = useEditor(() => ({ rev: 0 }));
  const dirty = ed.dirty;
  const setDirty = (on: boolean) => { if (on) ed.update((c) => ({ rev: c.rev + 1 })); };
  const [deleting, setDeleting] = useState<string | null>(null);

  const gridWrap = useRef<HTMLDivElement>(null);
  const [toolbarTop, setToolbarTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    const wrap = gridWrap.current;
    const row = actionsFor ? wrap?.querySelector(`[data-email="${actionsFor}"]`) : null;
    setToolbarTop(wrap && row ? row.getBoundingClientRect().top - wrap.getBoundingClientRect().top : null);
  }, [actionsFor, filter, users]);

  const current = users.find((u) => u.email === selected) ?? users[0]!;
  const currentPerms = perms[current.email] ?? allAccess();
  const visible = useMemo(
    () => users.filter((u) => u.email.toLowerCase().includes(filter.trim().toLowerCase())),
    [users, filter],
  );

  const setAccess = (entity: string, next: Access) => {
    setPerms((p) => ({ ...p, [current.email]: { ...(p[current.email] ?? allAccess()), [entity]: next } }));
    setDirty(true);
  };
  const setRole = (role: Role) => {
    setUsers((list) => list.map((u) => (u.email === current.email ? { ...u, role } : u)));
    setRoleOpen(false);
    setDirty(true);
  };

  const setShown = (next: Access) => {
    const shownNames = [...funds, ...permissionCompanies].filter((e) => e.toLowerCase().includes(entityFilter.trim().toLowerCase()));
    setPerms((p) => ({ ...p, [current.email]: { ...(p[current.email] ?? allAccess()), ...Object.fromEntries(shownNames.map((e) => [e, next])) } }));
    setDirty(true);
  };
  const match = (e: string) => e.toLowerCase().includes(entityFilter.trim().toLowerCase());
  const matrixGroup = (label: string, entities: string[]) => (
    <>
      <PermissionMatrixRow type="group" label={`${label} (${entities.filter(match).length})`} edit={false} view={false} />
      {entities.filter(match).map((e) => (
        <PermissionMatrixRow key={e} label={e} edit={currentPerms[e]!.edit} view={currentPerms[e]!.view} onChange={(n) => setAccess(e, n)} />
      ))}
    </>
  );

  return (
    <AppFrame area="settings" overlay={ed.guard.dialog}>
      <PageHeader title="User Management" />
      <PageBody>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: space.xl, alignItems: 'start' }}>
          {/* User list */}
          <section
            aria-labelledby="user-permissions"
            style={{ display: 'flex', flexDirection: 'column', gap: space.l, paddingRight: space.xl, borderRight: `1px solid ${color.stroke.divider}` }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: space.m }}>
              <Heading level={2} step="l" id="user-permissions">Users</Heading>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: space.s }}>
              <Button variant="secondary" leadingIcon={<Icon size="s" tone="inherit"><icons.AddBox /></Icon>}>Bulk add</Button>
              <Button variant="primary" leadingIcon={<Icon size="s" tone="inherit"><icons.PersonAdd /></Icon>}>Invite user</Button>
              <Button
                variant="secondary"
                leadingIcon={<Icon size="s" tone="inherit"><icons.Group /></Icon>}
                onClick={() => navigate(routes.company.overview('abc-co'))}
              >
                Manage company users
              </Button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: space.s, width: '100%', maxWidth: '28rem' }}>
              <div style={{ flex: 1 }}>
                <FloatingLabelInput label="Filter users by email" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} />
              </div>
              <ButtonIcon variant="tertiary" label="More filters" icon={<Icon size="s" tone="inherit"><icons.FilterList /></Icon>} />
            </div>

            {/* The toolbar floats outside the grid, which clips its cells; it is anchored to the row's top edge. */}
            <div ref={gridWrap} style={{ position: 'relative' }}>
              <DataGrid reading
                label="Firm users"
                head={
                  <>
                    <ColumnHeader grow={3}>Email</ColumnHeader>
                    <ColumnHeader grow={2}>Last Login</ColumnHeader>
                    <ColumnHeader width={size.target.minimum}><span className="scalar-visually-hidden">Actions</span></ColumnHeader>
                  </>
                }
              >
                {visible.map((u) => {
                  const sel = u.email === current.email;
                  return (
                    <Row
                      key={u.email}
                      data-email={u.email}
                      selected={sel}
                      onClick={() => setSelected(u.email)}
                      style={{ cursor: 'pointer' }}
                    >
                      <Cell>{u.email}</Cell>
                      <Cell>{u.lastLogin}</Cell>
                      <Cell style={{ justifyContent: 'flex-end' }}>
                        <ButtonIcon
                          variant="tertiary"
                          size="s"
                          label={`More actions for ${u.email}`}
                          aria-expanded={actionsFor === u.email}
                          onClick={(e) => { e.stopPropagation(); setSelected(u.email); setActionsFor((a) => (a === u.email ? null : u.email)); }}
                          icon={<Icon size="s" tone="inherit"><icons.MoreHoriz /></Icon>}
                        />
                      </Cell>
                    </Row>
                  );
                })}
              </DataGrid>
              {actionsFor && toolbarTop !== null && (
                <div style={{ position: 'absolute', right: 0, top: toolbarTop, transform: 'translateY(-100%)', zIndex: zIndex.overlay }}>
                  <RowActionToolbar
                    label={`Row actions for ${actionsFor}`}
                    onClose={() => setActionsFor(null)}
                    actions={[
                      { label: 'Edit user', icon: <Icon size="s" tone="inherit"><icons.Edit /></Icon>, onClick: () => setActionsFor(null) },
                      { label: 'Resend invite', icon: <Icon size="s" tone="inherit"><icons.Mail /></Icon>, onClick: () => setActionsFor(null) },
                      { label: 'Delete user', destructive: true, icon: <Icon size="s" tone="inherit"><icons.Delete /></Icon>, onClick: () => { setDeleting(actionsFor); setActionsFor(null); } },
                    ]}
                  />
                </div>
              )}
            </div>
            {visible.length === 0 && <Text step="s" tone="secondary">No users match “{filter}”.</Text>}
          </section>
          {/* User detail */}
          <section aria-labelledby="user-detail" style={{ display: 'flex', flexDirection: 'column', gap: space.l }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: space.m }}>
              <Heading level={2} step="l" id="user-detail">Permissions for {current.name}</Heading>
              <div style={{ marginLeft: 'auto' }}>
                <Button variant="primary" tone="positive" size="xs" disabled={!dirty || ed.saveState === 'saving'} onClick={() => ed.save()}>Save</Button>
              </div>
            </div>
            <div style={{ position: 'relative' }}>
              <ProfileHeader
                name={current.name}
                email={current.email}
                initials={current.initials}
                lastLogin={current.lastLoginLong ? `Last login: ${current.lastLogin}` : 'Has not logged in yet'}
                role={<RoleSelector role={current.role} open={roleOpen} onClick={() => setRoleOpen((o) => !o)} />}
              />
              {roleOpen && (
                <div style={{ position: 'absolute', top: '100%', left: '25%', zIndex: zIndex.overlay }}>
                  <MenuPanel label="Role">
                    {ROLES.map((r) => (
                      <SubmenuItem key={r} current={r === current.role} onClick={() => setRole(r)}>{r}</SubmenuItem>
                    ))}
                  </MenuPanel>
                </div>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: space.m }}>
              <div style={{ flex: 1 }}>
                <FloatingLabelInput label="Filter funds and companies" type="search" value={entityFilter} onChange={(e) => setEntityFilter(e.target.value)} />
              </div>
              <Button variant="tertiary" size="s" onClick={() => setShown({ edit: true, view: true })}>Edit all shown</Button>
              <Button variant="tertiary" size="s" onClick={() => setShown({ edit: false, view: true })}>View all shown</Button>
              <Button variant="tertiary" size="s" onClick={() => setShown({ edit: false, view: false })}>Clear shown</Button>
              <Text step="s" tone="secondary">Edit includes View.</Text>
            </div>
            <PermissionMatrix aria-label={`Permissions for ${current.email}`} style={{ maxHeight: '45vh', overflow: 'auto', border: `1px solid ${color.stroke.subtle}` }}>
              {matrixGroup('Funds', funds)}
              {matrixGroup('Companies', permissionCompanies)}
            </PermissionMatrix>
          </section>

        </div>
      </PageBody>
      <ConfirmationDialog
        open={deleting !== null}
        destructive
        title="Delete this user?"
        confirmLabel="Delete user"
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          setUsers((list) => list.filter((u) => u.email !== deleting));
          if (selected === deleting) setSelected(users[0]!.email);
          setDeleting(null);
        }}
      >
        {deleting} loses access to every fund and company immediately. This can’t be undone.
      </ConfirmationDialog>
    </AppFrame>
  );
}
