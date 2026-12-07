import { useEffect, useState } from 'react';
import {
  Alert, Button, Checkbox, ConfirmationDialog, CopyField, FloatingLabelInput, FormField, Heading, Label, Select, SelectMenu, SelectMenuOption, TagInput, Text, space,
} from '@scalar/design-system';
import type { ScreenProps } from '../../types.js';
import { FirmSettingsFrame, MenuAnchor, SidePanel, TwoColumn, touch, useTabEditor } from './FirmSettingsFrame.js';
import { firmRoles, sso } from './data.js';

export function SingleSignOn({ state }: ScreenProps) {
  const ed = useTabEditor();
  const [enforced, setEnforced] = useState(false);
  const [confirmEnforce, setConfirmEnforce] = useState(false);
  const [url, setUrl] = useState('');
  const [urlTouched, setUrlTouched] = useState(false);
  const urlError = urlTouched && url.trim() && !/^https:\/\/[^\s/]+\.[^\s]+$/i.test(url.trim()) ? 'Enter the full metadata URL, starting with https://' : undefined;
  const urlValid = url.trim() !== '' && !urlError && /^https:\/\/[^\s/]+\.[^\s]+$/i.test(url.trim());
  const [test, setTest] = useState<'idle' | 'testing' | 'ok'>('idle');
  useEffect(() => setTest('idle'), [url]);
  const runTest = () => { setTest('testing'); window.setTimeout(() => setTest('ok'), 700); };
  const [roleOpen, setRoleOpen] = useState(state === 'role-menu');
  const [role, setRole] = useState('Analyst');
  const [domains, setDomains] = useState<string[]>([]);
  useEffect(() => setRoleOpen(state === 'role-menu'), [state]);

  return (
    <FirmSettingsFrame tab="sso" editor={ed}>
      <TwoColumn
        left={
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: space.xs }}>
              <Heading level={2} step="l">Single Sign-On Settings</Heading>
              <Text step="m" tone="secondary">Enter your Identity Provider metadata URL to configure single sign-on.</Text>
            </div>
            <FloatingLabelInput
              label="Metadata URL"
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onBlur={() => setUrlTouched(true)}
              state={urlError ? 'error' : 'default'}
              helperText={urlError ?? 'The metadata URL from your identity provider, starting with https://'}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: space.m }}>
              <Button variant="secondary" disabled={!urlValid || test === 'testing'} onClick={runTest}>
                {test === 'testing' ? 'Testing…' : 'Test connection'}
              </Button>
              {!urlValid && <Text step="s" tone="secondary">Enter a valid metadata URL to test it.</Text>}
            </div>
            {test === 'ok' && <Alert tone="positive">Metadata fetched: 1 sign-in endpoint and 1 signing certificate found.</Alert>}
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <Checkbox
                checked={enforced}
                onChange={(e) => { if (e.target.checked) setConfirmEnforce(true); else { setEnforced(false); touch(ed); } }}
                description="Everyone at your firm must sign in through your identity provider. Password sign-in stops working."
              >
                Enforced SSO
              </Checkbox>
              <Checkbox description="Create a Scalar account the first time someone from your identity provider signs in, with the default role below.">
                Just In Time (JIT) Provisioning
              </Checkbox>
            </div>
            <div style={{ position: 'relative' }}>
              <FormField label="Default firm role" helperText="Firm role provisioned for new users">
                <Select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  onMouseDown={(e) => { e.preventDefault(); setRoleOpen((o) => !o); }}
                  aria-expanded={roleOpen}
                >
                  {firmRoles.map((r) => <option key={r}>{r}</option>)}
                </Select>
              </FormField>
              {roleOpen && (
                <MenuAnchor>
                  <SelectMenu label="Default firm role">
                    {firmRoles.map((r) => (
                      <SelectMenuOption key={r} selected={r === role} active={r === role} onSelect={() => { setRole(r); setRoleOpen(false); touch(ed); }}>
                        {r}
                      </SelectMenuOption>
                    ))}
                  </SelectMenu>
                </MenuAnchor>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: space.s }}>
              <Label step="l" weight="semiBold" as="span">Associated email domains</Label>
              <TagInput
                label="Associated email domains"
                prefix="@"
                placeholder="Add a domain"
                values={domains}
                onChange={(next) => { setDomains(next); touch(ed); }}
                validate={(v) => (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(v) ? undefined : 'Enter a domain such as spatical.com')}
              />
              <Text step="s" tone="secondary">Type a domain, then press Enter to add it. Users with these domains can sign in with SSO.</Text>
            </div>
          </>
        }
        right={
          <SidePanel label="Service Provider Metadata">
            <div style={{ display: 'flex', flexDirection: 'column', gap: space.xs }}>
              <Heading level={2} step="m">Service Provider Metadata</Heading>
              <Text step="s" tone="secondary">
                Use this information to configure your identity provider to enable Single Sign-On (SSO) for your firm.
              </Text>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: space.s }}>
              <Label step="l" weight="semiBold" as="span">Assertion Consumer Service (ACS) URL</Label>
              <CopyField label="Assertion Consumer Service (ACS) URL" value={sso.acsUrl} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: space.s }}>
              <Label step="l" weight="semiBold" as="span">Service Provider Entity ID</Label>
              <CopyField label="Service Provider Entity ID" value={sso.entityId} />
            </div>
          </SidePanel>
        }
      />
      <ConfirmationDialog
        open={confirmEnforce}
        destructive
        title="Enforce single sign-on?"
        confirmLabel="Enforce SSO"
        onCancel={() => setConfirmEnforce(false)}
        onConfirm={() => { setEnforced(true); setConfirmEnforce(false); touch(ed); }}
      >
        Users who sign in with a password are locked out once this is saved, including admins. Make sure at least one admin has signed in through your identity provider first.
      </ConfirmationDialog>
    </FirmSettingsFrame>
  );
}
