import { forwardRef, useId, type HTMLAttributes, type ReactNode } from 'react';
import { cx } from '../../utils/cx.js';
import { CheckboxItem } from '../checkbox/CheckboxItem.js';
import { ProgressBar } from '../feedback/ProgressBar.js';

export interface ActionsPanelStep {
  id: string;
  label: string;
  /** Ticked off. */
  done?: boolean;
  /** Not needed on this engagement (the other way of assigning the model was taken): struck through, counted as settled. */
  skipped?: boolean;
  /** On hold: the Pause button reads "Resume". */
  paused?: boolean;
}

export interface ActionsPanelRecurrent {
  id: string;
  label: string;
  /** The button's text. Default "Open". */
  actionLabel?: string;
  onAction?: () => void;
}

export interface ActionsPanelSwitch {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export interface ActionsPanelProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** Accessible name of the panel. Default "Valuation actions". */
  label?: string;
  /** Every step of the engagement, in order. Settled steps (done or skipped) are listed first under Completed. */
  steps: readonly ActionsPanelStep[];
  onStepChange?: (id: string, done: boolean) => void;
  /** Opens the step's date. Omit to hide the Date button. */
  onStepDate?: (id: string) => void;
  /** Pauses or resumes the step. Omit to hide the Pause button. */
  onStepPause?: (id: string) => void;
  /** Recurrent actions: one row each with an Open button. */
  recurrent?: readonly ActionsPanelRecurrent[];
  /** Other actions: one row each with a switch that applies at once. */
  switches?: readonly ActionsPanelSwitch[];
  /** The confirmation shown above the footer (an `Alert`). */
  alert?: ReactNode;
  /** Footer buttons: `ActionsPanelButton`s. */
  actions?: ReactNode;
}

/**
 * Actions panel — the dropdown behind the Valuation modal's Actions button
 * (Figma workboard-v2, "Workboard — Actions panel v2", 38:10496).
 *
 * The step checklist with its progress, then the recurrent actions, the other
 * actions as switches and the footer buttons. 380px wide on the Overlay
 * elevation; every row is built to the frame's measurements (Step 30px,
 * Recurrent and Switch rows 36px, Section 18px, buttons 20px).
 *
 * Accessibility: a labelled group; each step is a native checkbox named by its
 * text; the progress bar reports how many steps are settled; each switch is a
 * native `role="switch"` named by its row.
 */
export const ActionsPanel = forwardRef<HTMLDivElement, ActionsPanelProps>(function ActionsPanel(
  { label = 'Valuation actions', steps, onStepChange, onStepDate, onStepPause, recurrent, switches, alert, actions, className, ...rest },
  ref,
) {
  const uid = useId();
  const settled = steps.filter((s) => s.done || s.skipped);
  const remaining = steps.filter((s) => !s.done && !s.skipped);
  const percent = steps.length ? Math.round((settled.length / steps.length) * 100) : 0;

  const step = (s: ActionsPanelStep) => {
    const id = `${uid}-${s.id}`;
    return (
      <div key={s.id} className="scalar-actions-panel__step">
        <CheckboxItem size="s" id={id} checked={!!s.done} onChange={(e) => onStepChange?.(s.id, e.target.checked)} />
        <label htmlFor={id} className={cx('scalar-actions-panel__text', s.skipped && 'scalar-actions-panel__text--skipped')}>{s.label}</label>
        {onStepDate && <button type="button" className="scalar-actions-panel__link" onClick={() => onStepDate(s.id)} aria-label={`Date for ${s.label}`}>Date</button>}
        {onStepPause && (
          <button type="button" className="scalar-actions-panel__link" aria-pressed={!!s.paused} onClick={() => onStepPause(s.id)} aria-label={`${s.paused ? 'Resume' : 'Pause'} ${s.label}`}>
            {s.paused ? 'Resume' : 'Pause'}
          </button>
        )}
      </div>
    );
  };

  return (
    <div ref={ref} role="group" aria-label={label} className={cx('scalar-actions-panel', className)} {...rest}>
      <div className="scalar-actions-panel__section">
        <h3 className="scalar-actions-panel__heading">{settled.length ? 'Completed' : 'Remaining'}</h3>
        <ProgressBar label="Steps settled" value={percent} />
      </div>
      {settled.map(step)}
      {settled.length > 0 && remaining.length > 0 && (
        <div className="scalar-actions-panel__section"><h3 className="scalar-actions-panel__heading">Remaining</h3></div>
      )}
      {remaining.map(step)}

      {recurrent && recurrent.length > 0 && (
        <>
          <h3 className="scalar-actions-panel__heading">Recurrent Actions</h3>
          {recurrent.map((r) => (
            <div key={r.id} className="scalar-actions-panel__row">
              <span className="scalar-actions-panel__row-text">{r.label}</span>
              <button type="button" className="scalar-actions-panel__link" onClick={r.onAction} aria-label={`${r.actionLabel ?? 'Open'} ${r.label}`}>{r.actionLabel ?? 'Open'}</button>
            </div>
          ))}
        </>
      )}

      {switches && switches.length > 0 && (
        <>
          <h3 className="scalar-actions-panel__heading">Other Actions</h3>
          {switches.map((w) => {
            const id = `${uid}-sw-${w.id}`;
            return (
              <div key={w.id} className="scalar-actions-panel__row">
                <label htmlFor={id} className="scalar-actions-panel__row-text">{w.label}</label>
                <span className="scalar-actions-panel__switch">
                  <input id={id} type="checkbox" role="switch" className="scalar-choice-input" checked={w.checked} onChange={(e) => w.onChange(e.target.checked)} />
                  <span className="scalar-switch scalar-switch--s" aria-hidden><span className="scalar-switch__knob" /></span>
                </span>
              </div>
            );
          })}
        </>
      )}

      {alert}
      {actions && <div className="scalar-actions-panel__footer">{actions}</div>}
    </div>
  );
});

/** A footer button of the panel (Figma Button, 20px): `primary` Send Final Invoice, `negative` Cancel Engagement. */
export const ActionsPanelButton = forwardRef<HTMLButtonElement, { tone?: 'primary' | 'negative' } & HTMLAttributes<HTMLButtonElement> & { onClick?: () => void }>(
  function ActionsPanelButton({ tone = 'primary', className, ...rest }, ref) {
    return <button ref={ref} type="button" className={cx('scalar-actions-panel__button', `scalar-actions-panel__button--${tone}`, className)} {...rest} />;
  },
);
