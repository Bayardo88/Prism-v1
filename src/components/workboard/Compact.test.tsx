import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { renderWithProvider } from '../../test/render.js';
import { AssigneeCard } from './Assignees.js';
import { DealCard } from './DealCard.js';
import { NoteCard } from './ValuationNotes.js';

describe('compact (workboard-v2 Valuation dialog)', () => {
  it('AssigneeCard edits with the text "Edit", named for its role', async () => {
    const onEdit = vi.fn();
    renderWithProvider(<AssigneeCard compact roleLabel="Valuation Lead" name="Jimmy Hendrix" onEdit={onEdit} />);
    const b = screen.getByRole('button', { name: 'Edit valuation lead' });
    expect(b).toHaveTextContent('Edit');
    await userEvent.click(b);
    expect(onEdit).toHaveBeenCalled();
  });

  it('AssigneeCard action replaces the edit button', () => {
    renderWithProvider(<AssigneeCard compact roleLabel="Primary Contact" name="Bob" onEdit={() => undefined} action={<button type="button">Notes</button>} />);
    expect(screen.getByRole('button', { name: 'Notes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit/ })).toBeNull();
  });

  it('NoteCard deletes with the text "Delete", named for its author', async () => {
    const onDelete = vi.fn();
    renderWithProvider(<NoteCard compact author="Olivia Barrand" timestamp="now" onDelete={onDelete}>Note</NoteCard>);
    const b = screen.getByRole('button', { name: 'Delete note by Olivia Barrand' });
    expect(b).toHaveTextContent('Delete');
    await userEvent.click(b);
    expect(onDelete).toHaveBeenCalled();
  });

  it('DealCard edits its owner with the text "Edit"', () => {
    renderWithProvider(<DealCard compact title="Deal" owner={{ name: 'James H', role: 'EM' }} onEditOwner={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Edit owner' })).toHaveTextContent('Edit');
  });

  it('keeps the icon buttons by default', () => {
    renderWithProvider(<AssigneeCard roleLabel="Valuation Lead" name="Jimmy Hendrix" onEdit={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Change valuation lead' })).not.toHaveTextContent('Edit');
  });
});
