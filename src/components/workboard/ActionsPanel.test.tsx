import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderWithProvider, checkA11y } from '../../test/render.js';
import { ActionsPanel, ActionsPanelButton } from './ActionsPanel.js';

const steps = [
  { id: 'a', label: 'Send Onboarding', done: true },
  { id: 'b', label: 'Assign Model (Argentina)', skipped: true },
  { id: 'c', label: 'Prepare Model' },
  { id: 'd', label: 'Send Final Report' },
];

describe('ActionsPanel', () => {
  it('settled steps go under Completed with a progress value, the rest under Remaining', () => {
    renderWithProvider(<ActionsPanel steps={steps} />);
    expect(screen.getByRole('heading', { name: 'Completed' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Remaining' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Steps settled' })).toHaveAttribute('aria-valuenow', '50');
  });

  it('with nothing settled the single heading is Remaining and the bar is empty', () => {
    renderWithProvider(<ActionsPanel steps={[{ id: 'a', label: 'One' }]} />);
    expect(screen.getByRole('heading', { name: 'Remaining' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Completed' })).toBeNull();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('ticking, pausing, switching and the actions call back', async () => {
    const onStepChange = vi.fn(); const onStepPause = vi.fn(); const onChange = vi.fn(); const onAction = vi.fn();
    renderWithProvider(
      <ActionsPanel
        steps={steps}
        onStepChange={onStepChange}
        onStepPause={onStepPause}
        recurrent={[{ id: 'e', label: 'Onboarding Email', onAction }]}
        switches={[{ id: 'rush', label: 'Model Rush', checked: false, onChange }]}
        actions={<ActionsPanelButton tone="negative">Cancel Engagement</ActionsPanelButton>}
      />,
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'Prepare Model' }));
    expect(onStepChange).toHaveBeenCalledWith('c', true);
    await userEvent.click(screen.getByRole('button', { name: 'Pause Prepare Model' }));
    expect(onStepPause).toHaveBeenCalledWith('c');
    await userEvent.click(screen.getByRole('button', { name: 'Open Onboarding Email' }));
    expect(onAction).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('switch', { name: 'Model Rush' }));
    expect(onChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole('button', { name: 'Cancel Engagement' })).toBeInTheDocument();
  });

  it('forwards ref and className, and has no axe violations', async () => {
    const ref = createRef<HTMLDivElement>();
    const { container } = renderWithProvider(
      <ActionsPanel ref={ref} className="x" steps={steps} onStepDate={() => undefined} onStepPause={() => undefined}
        recurrent={[{ id: 'e', label: 'Onboarding Email' }]} switches={[{ id: 's', label: 'Model Rush', checked: true, onChange: () => undefined }]} />,
    );
    expect(ref.current).toHaveClass('scalar-actions-panel', 'x');
    await checkA11y(container);
  });
});
