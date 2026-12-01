/** Workboard settings (26:9145): the tone of each next step. Tones come from the design system, so contrast always passes. */
import { useState } from 'react';
import { ActionPill, Alert, Button, FloatingLabelSelect, Modal, Text, space, type WorkflowTone } from '@scalar/design-system';
import { STEPS, TONE_CHOICES } from './data.js';

export const DEFAULT_TONES: Record<string, WorkflowTone> = Object.fromEntries(STEPS.map((s) => [s.label, s.tone]));

export function SettingsModal({ tones, onSave, onClose }: { tones: Record<string, WorkflowTone>; onSave: (t: Record<string, WorkflowTone>) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(tones);
  return (
    <Modal
      open
      onClose={onClose}
      title="Workboard settings"
      size="l"
      footer={(
        <>
          <Button variant="tertiary" onClick={() => setDraft(DEFAULT_TONES)}>Reset to defaults</Button>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: space.s }}>
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={() => { onSave(draft); onClose(); }}>Save preset</Button>
          </div>
        </>
      )}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: space.s }}>
        <Alert tone="info" title="Next-step colours">
          Pick a tone for each next step. Tones come from the design system, so contrast always passes in Light and Dark. The label and ring icon stay visible whatever tone you choose.
        </Alert>
        {STEPS.filter((s) => !s.followUp).map((s) => (
          <div key={s.label} style={{ display: 'grid', gridTemplateColumns: '1fr 140px 1fr', alignItems: 'center', gap: space.m }}>
            <Text step="m">{s.label}</Text>
            <FloatingLabelSelect label="Tone" value={draft[s.label] ?? s.tone} onChange={(e) => setDraft({ ...draft, [s.label]: e.target.value as WorkflowTone })}>
              {TONE_CHOICES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </FloatingLabelSelect>
            <ActionPill size="s" fullWidth label={s.label} tone={draft[s.label] ?? s.tone} onMenuToggle={() => undefined} menuLabel={`${s.label} preview`} />
          </div>
        ))}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px 1fr', alignItems: 'center', gap: space.m }}>
          <Text step="m">Cancel Engagement</Text>
          <Text step="s" tone="secondary">Red (overdue)</Text>
          <ActionPill size="s" fullWidth label="Cancel Engagement" tone="brand" urgency="overdue" onMenuToggle={() => undefined} />
        </div>
      </div>
    </Modal>
  );
}
