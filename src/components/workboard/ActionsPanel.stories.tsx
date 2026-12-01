import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Alert } from '../feedback/Alert.js';
import { ActionsPanel, ActionsPanelButton, type ActionsPanelStep } from './ActionsPanel.js';

const LABELS = [
  'Send Onboarding to Client', 'Prepare Model', 'Review Model', 'Assign Model (Argentina)', 'Assign Model (Other Analyst)',
  'Assign Model (No Support)', 'Review Draft and Send to Client', 'Assign Final Report', 'Save Final Report', 'Send Final Report',
];
const steps = (done: number[], skipped: number[] = []): ActionsPanelStep[] =>
  LABELS.map((label, i) => ({ id: String(i), label, done: done.includes(i), skipped: skipped.includes(i) }));

const noop = () => undefined;
const meta = {
  title: 'Workboard/Actions Panel',
  component: ActionsPanel,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  args: { steps: steps([]) },
} satisfies Meta<typeof ActionsPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

/** 38:10497. Nothing ticked: Remaining, an empty bar, then the steps. */
export const Remaining: Story = { args: { steps: steps([]), onStepDate: noop, onStepPause: noop } };

/** 38:10753. Ticked and skipped steps move under Completed; the rest stay under Remaining. */
export const InProgress: Story = { args: { steps: steps([0, 1, 2, 4], [3, 5]), onStepDate: noop, onStepPause: noop } };

function Interactive() {
  const [list, setList] = useState(steps([0, 1, 2, 4], [3, 5]));
  const [paused, setPaused] = useState<string[]>([]);
  const [on, setOn] = useState<Record<string, boolean>>({ rush: true });
  const [cancel, setCancel] = useState(false);
  return (
    <ActionsPanel
      steps={list.map((s) => ({ ...s, paused: paused.includes(s.id) }))}
      onStepChange={(id, done) => setList((l) => l.map((s) => (s.id === id ? { ...s, done } : s)))}
      onStepDate={noop}
      onStepPause={(id) => setPaused((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))}
      recurrent={[{ id: 'e', label: 'Onboarding Email' }, { id: 'd', label: 'Browse Documents' }, { id: 'r', label: 'Process Report' }]}
      switches={[
        { id: 'rush', label: 'Model Rush', checked: !!on.rush, onChange: (c) => setOn({ ...on, rush: c }) },
        { id: 'wait', label: 'Model is Waiting', checked: !!on.wait, onChange: (c) => setOn({ ...on, wait: c }) },
        { id: 'pause', label: 'Pause Engagement', checked: !!on.pause, onChange: (c) => setOn({ ...on, pause: c }) },
      ]}
      alert={cancel ? <Alert tone="negative" title="Cancel Engagement" onDismiss={() => setCancel(false)}>This action can not be undone, be aware.</Alert> : undefined}
      actions={(
        <>
          <ActionsPanelButton>Send Final Invoice</ActionsPanelButton>
          <ActionsPanelButton tone="negative" onClick={() => setCancel(true)}>Cancel Engagement</ActionsPanelButton>
        </>
      )}
    />
  );
}

/** 38:11007. The full panel: recurrent actions, switches and the footer; Cancel Engagement asks for confirmation first. */
export const RecurrentAndOther: Story = { render: () => <Interactive /> };
