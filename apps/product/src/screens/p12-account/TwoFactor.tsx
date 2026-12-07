/**
 * Account — Two-Factor Authentication (Figma 12 · Account Settings). The
 * 2FA switch (locked on when the firm's policy requires it) and the one-time
 * backup codes, with Generate new codes / Download / Print.
 */
import { useEffect, useState } from 'react';
import {
  Button, Heading, Chip, CodeGrid, ConfirmationDialog, FormField, Icon, Input, Modal, Switch, Text, color, icons, space,
} from '@scalar/design-system';
import type { ScreenProps } from '../../types.js';
import { AppFrame, PageBody } from '../../shell/AppFrame.js';
import { PageHeader } from '../../shell/PageHeader.js';
import { firmPolicy } from '../../data/fixtures.js';
import { ACCOUNT_TABS } from './tabs.js';

const INITIAL_CODES = [
  'cfzayoya', 'cn4jucjc', 'prjcxh3b', 'tmohpi2j', '4udlogk7',
  'odkddx2o', 'pplbe5m3', 'nlt2pwam', 'sas6e2nm', 'cy7gqw74',
];

const randomCode = () => Array.from({ length: 8 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');

export function TwoFactor(_props: ScreenProps) {
  const [codes, setCodes] = useState(INITIAL_CODES);
  const [confirming, setConfirming] = useState(false);
  const [revealed, setRevealed] = useState(false);
  // Showing codes asks for the account password again. The prototype accepts any non-empty value.
  const [reauth, setReauth] = useState(false);
  const [pw, setPw] = useState('');
  const [pwError, setPwError] = useState<string | undefined>();
  const closeReauth = () => { setReauth(false); setPw(''); setPwError(undefined); };
  const confirmReauth = () => {
    if (!pw.trim()) { setPwError('Enter your password to show the codes'); return; }
    closeReauth();
    setRevealed(true);
  };
  // Recovery codes hide again on their own so they are never left on screen.
  useEffect(() => {
    if (!revealed) return;
    const t = window.setTimeout(() => setRevealed(false), 60_000);
    return () => window.clearTimeout(t);
  }, [revealed]);

  const download = () => {
    const blob = new Blob([codes.join('\n')], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'scalar-backup-codes.txt';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <AppFrame area="settings">
      <PageHeader title="Account" tabs={ACCOUNT_TABS} current="two-factor" />
      <PageBody>
        <div style={{ display: 'flex', flexDirection: 'column', gap: space.xl, width: '100%', maxWidth: '44rem' }}>
          <section aria-labelledby="tf-activate" style={{ display: 'flex', flexDirection: 'column', gap: space.m }}>
            <Heading level={2} step="m" id="tf-activate">Two-factor authentication</Heading>
            <div style={{ display: 'flex', flexDirection: 'column', gap: space.m }}>
              {firmPolicy.require2fa && (
                <Text step="s" tone="secondary">
                  Your organization requires two-factor authentication. You cannot turn it off while this policy is in effect.
                </Text>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: space.m }}>
                <Switch checked disabled={firmPolicy.require2fa} readOnly={firmPolicy.require2fa}>Enable Two Factor Authentication</Switch>
                {firmPolicy.require2fa && <Chip size="s" styleVariant="info" leadingIcon={<Icon size="xs" tone="inherit"><icons.Lock /></Icon>}>On, required by your organization</Chip>}
              </div>
            </div>
          </section>
          <section
            aria-labelledby="tf-codes"
            style={{ display: 'flex', flexDirection: 'column', gap: space.m, paddingTop: space.xl, borderTop: `1px solid ${color.stroke.divider}` }}
          >
            <Heading level={2} step="m" id="tf-codes">Backup codes</Heading>
            <div style={{ display: 'flex', flexDirection: 'column', gap: space.l }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: space.s }}>
                <Text step="m">Keep these codes safe, but accessible.</Text>
                <Text step="s" tone="secondary">
                  If you lose access to your authentication device, you can use one of these backup codes to sign in to
                  your account. Each code may be used only once. Make a copy of these codes and store it somewhere safe.
                </Text>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: space.m }}>
                <CodeGrid
                  codes={codes}
                  masked={!revealed}
                  actions={
                    <>
                      <Button variant="tertiary" onClick={() => (revealed ? setRevealed(false) : setReauth(true))} leadingIcon={<Icon size="s" tone="inherit">{revealed ? <icons.VisibilityOff /> : <icons.Visibility />}</Icon>}>{revealed ? 'Hide codes' : 'Show codes'}</Button>
                      <Button variant="tertiary" onClick={download} leadingIcon={<Icon size="s" tone="inherit"><icons.CloudDownload /></Icon>}>Download codes</Button>
                      <Button variant="tertiary" disabled={!revealed} onClick={() => window.print()} leadingIcon={<Icon size="s" tone="inherit"><icons.Print /></Icon>}>Print codes</Button>
                    </>
                  }
                />
                <Button
                  variant="secondary"
                  leadingIcon={<Icon size="s" tone="inherit"><icons.Refresh /></Icon>}
                  onClick={() => setConfirming(true)}
                >
                  Generate new codes
                </Button>
              </div>
            </div>
          </section>
        </div>
      </PageBody>
      <Modal
        open={reauth}
        size="s"
        onClose={closeReauth}
        title="Confirm it's you"
        footer={<><Button variant="tertiary" onClick={closeReauth}>Cancel</Button><Button variant="primary" onClick={confirmReauth}>Show codes</Button></>}
      >
        <FormField label="Password" helperText={pwError ?? "Backup codes can sign in to your account, so we ask for your password before showing them."} state={pwError ? 'error' : 'default'}>
          <Input type="password" autoComplete="current-password" aria-label="Password" value={pw} onChange={(e) => { setPw(e.target.value); setPwError(undefined); }} onKeyDown={(e) => { if (e.key === 'Enter') confirmReauth(); }} />
        </FormField>
      </Modal>
      <ConfirmationDialog
        open={confirming}
        title="Generate new backup codes?"
        confirmLabel="Generate new codes"
        onCancel={() => setConfirming(false)}
        onConfirm={() => { setCodes(codes.map(randomCode)); setRevealed(true); setConfirming(false); }}
      >
        Your current codes stop working as soon as new ones are generated. Download or print the new set before you leave this page.
      </ConfirmationDialog>
    </AppFrame>
  );
}
