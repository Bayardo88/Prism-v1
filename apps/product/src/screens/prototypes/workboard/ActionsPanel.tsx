/**
 * The Valuation dialog's Actions dropdown, on the design system's `ActionsPanel` (Figma workboard-v2 38:10496).
 * The checklist is controlled by the dialog (`actionsFlow.ts`), so the header's next action, the Status chip
 * and this list always agree.
 */
import { useState } from 'react';
import { ActionsPanel as Panel, ActionsPanelButton, Alert } from '@scalar/design-system';
import { ACTION_STEPS, skippedOf } from './actionsFlow.js';

export function ActionsPanel({ done, onSelect, onOnboardingEmail }: {
  /** Actions shown ticked (done, or being ticked right now). */
  done: readonly string[];
  /** An action was ticked or un-ticked. */
  onSelect: (label: string) => void;
  /** "Onboarding Email" was opened: the same review-and-send as the Start Onboarding Email button. */
  onOnboardingEmail?: () => void;
}) {
  const [paused, setPaused] = useState<string[]>([]);
  const [on, setOn] = useState({ rush: true, waiting: false, pause: false });
  const [cancelling, setCancelling] = useState(false);
  const skipped = skippedOf(done);

  return (
    <Panel
      steps={ACTION_STEPS.map((label) => ({ id: label, label, done: done.includes(label), skipped: skipped.includes(label) && !done.includes(label), paused: paused.includes(label) }))}
      onStepChange={(id) => { if (!skipped.includes(id)) onSelect(id); }}
      onStepDate={() => undefined}
      onStepPause={(id) => setPaused((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))}
      recurrent={['Onboarding Email', 'Browse Documents', 'Process Report'].map((label) => ({ id: label, label, onAction: label === 'Onboarding Email' ? onOnboardingEmail : undefined }))}
      switches={[
        { id: 'rush', label: 'Model Rush', checked: on.rush, onChange: (rush) => setOn({ ...on, rush }) },
        { id: 'waiting', label: 'Model is Waiting', checked: on.waiting, onChange: (waiting) => setOn({ ...on, waiting }) },
        { id: 'pause', label: 'Pause Engagement', checked: on.pause, onChange: (pause) => setOn({ ...on, pause }) },
      ]}
      alert={cancelling ? <Alert tone="negative" title="Cancel Engagement" onDismiss={() => setCancelling(false)}>This action can not be undone, be aware.</Alert> : undefined}
      actions={(
        <>
          <ActionsPanelButton>Send Final Invoice</ActionsPanelButton>
          <ActionsPanelButton tone="negative" onClick={() => setCancelling(true)}>Cancel Engagement</ActionsPanelButton>
        </>
      )}
    />
  );
}
