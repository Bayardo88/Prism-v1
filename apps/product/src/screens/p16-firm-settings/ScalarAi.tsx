import { useEffect, useState } from 'react';
import { Checkbox, ConfirmationDialog, FloatingLabelSelect, Heading, Icon, SelectMenu, SelectMenuOption, Text, icons, space } from '@scalar/design-system';
import type { ScreenProps } from '../../types.js';
import { FirmSettingsFrame, MenuAnchor, touch, useTabEditor } from './FirmSettingsFrame.js';
import { effortLevels, premiumEfforts, type Effort } from './data.js';

type Open = 'max' | 'default' | undefined;
const fromState = (s: string): Open => (s === 'max-menu' ? 'max' : s === 'default-menu' ? 'default' : undefined);

const effortHelp: Record<Effort, string> = {
  Fastest: 'Quick answers from a lightweight pass. Lowest credit use.',
  Standard: 'Everyday questions with a short check of the sources.',
  Balanced: 'More sources and a longer check. Uses more credits.',
  High: 'Thorough analysis across many sources. Slower.',
  Maximum: 'Deepest analysis. Slowest and highest credit use.',
};

export function ScalarAi({ state }: ScreenProps) {
  const ed = useTabEditor();
  const [mcp, setMcp] = useState(true);
  const [confirmMcp, setConfirmMcp] = useState(false);
  const [open, setOpen] = useState<Open>(fromState(state));
  const [max, setMax] = useState<Effort>('Fastest');
  const [def, setDef] = useState<Effort>('Fastest');
  useEffect(() => setOpen(fromState(state)), [state]);

  const rank = (e: Effort) => effortLevels.indexOf(e);
  /** The effort list. With a cap, options above it are disabled — the default can never exceed the maximum. */
  const menu = (label: string, value: Effort, onPick: (e: Effort) => void, cap?: Effort) => (
    <MenuAnchor>
      <SelectMenu label={label}>
        {effortLevels.map((e) => (
          <SelectMenuOption
            key={e}
            selected={e === value}
            active={e === value}
            disabled={cap ? rank(e) > rank(cap) : false}
            onSelect={() => onPick(e)}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: space.xs }}>
              {e}
              {premiumEfforts.includes(e) && (
                <Icon size="s" tone="brand" label="Uses extra AI credits"><icons.Paid /></Icon>
              )}
            </span>
          </SelectMenuOption>
        ))}
      </SelectMenu>
    </MenuAnchor>
  );
  const toggle = (which: Exclude<Open, undefined>) => (e: { preventDefault: () => void }) => {
    e.preventDefault();
    setOpen((o) => (o === which ? undefined : which));
  };

  return (
    <FirmSettingsFrame tab="scalarAi" editor={ed}>
      <section style={{ display: 'flex', flexDirection: 'column', gap: space.l, width: '100%', maxWidth: '28rem', minWidth: '0' }}>
        <Heading level={1} step="l">Scalar AI</Heading>
        <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: space.m, rowGap: space.xs }}>
          {effortLevels.map((e) => (
            <div key={e} style={{ display: 'contents' }}>
              <Text as="dt" step="s" weight="semiBold">{e}</Text>
              <Text as="dd" step="s" tone="secondary" style={{ margin: 0 }}>{effortHelp[e]}</Text>
            </div>
          ))}
        </dl>
        <div style={{ position: 'relative' }}>
          <FloatingLabelSelect
            label="Maximum Allowed Effort"
            value={max}
            onMouseDown={toggle('max')}
            onChange={(e) => setMax(e.target.value as Effort)}
            aria-expanded={open === 'max'}
            helperText="The highest effort anyone at your firm can choose. Higher effort is slower and uses more AI credits."
          >
            {effortLevels.map((e) => <option key={e}>{e}</option>)}
          </FloatingLabelSelect>
          {open === 'max' && menu('Maximum Allowed Effort', max, (next) => {
            setMax(next);
            if (rank(def) > rank(next)) setDef(next);
            setOpen(undefined);
            touch(ed);
          })}
        </div>
        <div style={{ position: 'relative' }}>
          <FloatingLabelSelect
            label="Default Selected Effort"
            value={def}
            onMouseDown={toggle('default')}
            onChange={(e) => setDef(e.target.value as Effort)}
            aria-expanded={open === 'default'}
            helperText={`What Scalar AI starts with. It cannot be higher than the maximum allowed effort (${max}).`}
          >
            {effortLevels.map((e) => <option key={e} disabled={rank(e) > rank(max)}>{e}</option>)}
          </FloatingLabelSelect>
          {open === 'default' && menu('Default Selected Effort', def, (next) => { setDef(next); setOpen(undefined); touch(ed); }, max)}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <Checkbox description="Scalar AI suggests a document type and folder when a file is uploaded. You can change the suggestion.">
            Enable Document Auto-Classification
          </Checkbox>
          <Checkbox
            checked={mcp}
            onChange={(e) => { if (e.target.checked) { setMcp(true); touch(ed); } else setConfirmMcp(true); }}
            description="Lets people at your firm connect external AI apps, such as Claude Desktop, to Scalar through MCP. Connected apps can read what each person can access. Manage connections under Account, Connected Apps."
          >
            Allow external AI apps to connect (MCP)
          </Checkbox>
        </div>
      </section>
      <ConfirmationDialog
        open={confirmMcp}
        destructive
        title="Turn off external AI app connections?"
        confirmLabel="Turn off"
        onCancel={() => setConfirmMcp(false)}
        onConfirm={() => { setMcp(false); setConfirmMcp(false); touch(ed); }}
      >
        Apps that are already connected, such as Claude Desktop, lose access when this is saved.
      </ConfirmationDialog>
    </FirmSettingsFrame>
  );
}
