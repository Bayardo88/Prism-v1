import { describe, expect, it } from 'vitest';
import { ACTION_STEPS, doneFromRow, firstOpen, nextAfter, rowStepOf, skippedOf, statusOf, toggled } from './actionsFlow.js';

describe('Valuation dialog actions flow', () => {
  it('a valuation that has not started shows Send Onboarding to Client and is Pending', () => {
    expect(firstOpen([])).toBe('Send Onboarding to Client');
    expect(statusOf([])).toBe('Pending');
  });

  it('is In progress once anything is done and Complete when everything is settled', () => {
    expect(statusOf(['Send Onboarding to Client'])).toBe('In progress');
    const all = ACTION_STEPS.filter((l) => !['Assign Model (Argentina)', 'Assign Model (No Support)'].includes(l));
    expect(statusOf(all)).toBe('Complete');
  });

  it('after an action the next in line is the first open one after it', () => {
    expect(nextAfter('Send Onboarding to Client', ['Send Onboarding to Client'])).toBe('Prepare Model');
    // Selecting a later action first: the next in line is after it, and the earlier ones are not lost.
    expect(nextAfter('Review Model', ['Review Model'])).toBe('Assign Model (Argentina)');
    expect(nextAfter('Send Final Report', ['Send Final Report'])).toBe('Send Onboarding to Client');
  });

  it('assigning the model one way skips the other two', () => {
    expect(skippedOf(['Assign Model (Other Analyst)'])).toEqual(['Assign Model (Argentina)', 'Assign Model (No Support)']);
    expect(nextAfter('Review Model', ['Review Model', 'Assign Model (Other Analyst)'])).toBe('Review Draft and Send to Client');
  });

  it('ticks on and off', () => {
    expect(toggled([], 'Prepare Model')).toEqual(['Prepare Model']);
    expect(toggled(['Prepare Model'], 'Prepare Model')).toEqual([]);
  });

  it('starts a dialog from the grid row it was opened on', () => {
    expect(doneFromRow(0)).toEqual([]);
    // Row step 3 is "Prepare Model": onboarding is done.
    expect(doneFromRow(3)).toEqual(['Send Onboarding to Client']);
    // Row step 5 is "Review Draft and Send to Client": the model was assigned to the analyst.
    expect(doneFromRow(5)).toEqual(['Send Onboarding to Client', 'Prepare Model', 'Review Model', 'Assign Model (Other Analyst)']);
  });

  it('maps an action back to a grid step when the grid has one', () => {
    expect(rowStepOf('Prepare Model')).toBe(3);
    expect(rowStepOf('Save Final Report')).toBeUndefined();
    expect(rowStepOf(null)).toBe(9);
  });
});
