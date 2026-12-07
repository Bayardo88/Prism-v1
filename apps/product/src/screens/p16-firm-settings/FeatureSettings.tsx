import { Checkbox, Heading, space } from '@scalar/design-system';
import type { ScreenProps } from '../../types.js';
import { firmPolicy } from '../../data/fixtures.js';
import { FirmSettingsFrame, useTabEditor } from './FirmSettingsFrame.js';

interface Feature { label: string; on: boolean; help: string }

/** Settings are grouped by what they change, and the help is written out, not hidden in a tooltip (audit ST2). */
const groups: { title: string; items: Feature[] }[] = [
  {
    title: 'Security',
    items: [
      { label: 'Require 2FA for all Users', on: firmPolicy.require2fa, help: 'Every user must set up two-factor authentication before their next sign-in.' },
    ],
  },
  {
    title: 'Features',
    items: [
      { label: 'Enable Daily NAV', on: true, help: 'Turns on Daily NAV monitoring and its settings tabs for this firm.' },
      { label: 'Show Process Management Columns', on: true, help: 'Adds status, owner and due-date columns to the Valuations list.' },
    ],
  },
  {
    title: 'Data entry',
    items: [
      { label: 'Enter values in the displayed number format', on: false, help: 'Typed figures follow the page number format (thousands, millions) instead of whole units.' },
    ],
  },
];

export function FeatureSettings(_: ScreenProps) {
  const ed = useTabEditor();
  return (
    <FirmSettingsFrame tab="settings" editor={ed}>
      <Heading level={1} step="l">Feature Settings</Heading>
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title} style={{ display: 'flex', flexDirection: 'column', gap: space.s }}>
          <Heading level={2} step="m">{g.title}</Heading>
          {g.items.map((f) => (
            <Checkbox key={f.label} defaultChecked={f.on} description={f.help}>{f.label}</Checkbox>
          ))}
        </section>
      ))}
    </FirmSettingsFrame>
  );
}
