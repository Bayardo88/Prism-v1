import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../button/Button.js';
import { Chip } from '../chip/Chip.js';
import { Link } from '../core/Link.js';
import { SegmentedControl } from '../actions-menus/Actions.js';
import { AssigneeCard, DealCard, FigureList, NoteCard, NoteComposer, ValuationModal, ValuationPanel, ValuationSummary } from './index.js';

const noop = () => undefined;

/**
 * Figma workboard-v2 (mZ0cFiczRr3UCglYIO6Ot0) "Valuation dialog", 16:1888: the newer Valuation modal.
 * 16px ground, 12px between cards, text "Edit" / "Delete" buttons (`compact`) and the 20px outlined buttons.
 * The model has no support yet, so the Model panel asks for it (32:8859).
 */
function Dialog() {
  return (
    <ValuationModal
      open
      onClose={noop}
      aria-label="Valuation: 7Learnings GmbH (409A)"
      summary={(
        <ValuationSummary
          tags={(
            <>
              <Chip styleVariant="positive">New Business</Chip>
              <span className="scalar-valuation-summary__notice">NOTICE: This Valuation has a special Notice message on it in Attio</span>
            </>
          )}
          status={(
            <>
              <Button variant="primary" size="m">Send Onboarding to Client</Button>
              <span className="scalar-valuation-summary__status-label">Status:</span>
              <Chip styleVariant="positive">In progress</Chip>
              <Button variant="tertiary" size="m" onClick={noop}>Close</Button>
            </>
          )}
          subject={<Link href="#company">7Learnings GmbH (409A)</Link>}
          meta={(
            <>
              <span className="scalar-valuation-summary__meta-label">Folder:</span>
              <Link href="#folder" size="s">IRC 409A 2025.12</Link>
              <Chip styleVariant="info">5 Documents</Chip>
              <Button variant="secondary" size="xs">Start Onboarding Email: <Chip styleVariant="default">0 / 0 Documents</Chip><Chip styleVariant="default">0 / 0 Questions</Chip></Button>
              <Button variant="secondary" size="xs">Process Report</Button>
            </>
          )}
          people={(
            <>
              <AssigneeCard compact emphasis="lead" roleLabel="Engagement Manager" name="James Hemingway" onEdit={noop} />
              <AssigneeCard compact emphasis="outline" roleLabel="Valuation Lead" name="Jimmy Hendrix" onEdit={noop} />
              <AssigneeCard compact roleLabel="Other Consultant" name="Ernest Davinci" onEdit={noop} />
              <AssigneeCard compact roleLabel="Other Consultant" name="Pablo Picasso" onEdit={noop} />
            </>
          )}
          figures={(
            <FigureList
              items={[
                { label: 'Valuation Date:', value: '12/31/2025' }, { label: 'Valuation Fee:', value: '$3,500' }, { label: 'Net Value:', value: '$3,500' },
                { label: 'Split:', value: '$3,500' }, { label: 'Booking Date:', value: '12/17/2025' },
              ]}
            />
          )}
          aside={(
            <DealCard
              compact
              title="Deal"
              stage="In service"
              company="7Learnings GmbH (409A)"
              companyHref="#deal"
              notice="NOTICE: Per Matt, no need to send an EL for this"
              contract="Signed_EL"
              contractHref="#contract"
              contractAction={<Button variant="secondary" size="xs">Send Final Invoice</Button>}
              totals={[{ label: 'NET', value: '$3,500' }, { label: 'DUE', value: '$3,500' }]}
              owner={{ name: 'James Hemingway', role: 'EM' }}
              onEditOwner={noop}
            />
          )}
        />
      )}
    >
      <ValuationPanel
        title="Valued Entity"
        action={<Button variant="secondary" size="xs" aria-label="Valued entity notes">Notes</Button>}
        footer={(
          <>
            <AssigneeCard compact emphasis="inverse" roleLabel="Primary Contact" name="Bob Dylan" action={<Button variant="secondary" size="xs" aria-label="Primary contact notes">Notes</Button>} />
            <AssigneeCard compact emphasis="muted" roleLabel="Sales Rep" name="Leonel Messi" onEdit={noop} />
          </>
        )}
      >
        <Link href="#company" size="m">7Learnings GmbH (409A)</Link>
      </ValuationPanel>
      <ValuationPanel
        title="Model"
        action={<SegmentedControl label="Model team" value="arg" onChange={noop} options={[{ value: 'arg', label: 'ARG' }, { value: 'slc', label: 'SLC' }, { value: 'waiting', label: 'Is Waiting' }]} />}
      >
        <div className="scalar-valuation-panel__empty">
          <p className="scalar-valuation-panel__empty-title">A model support needs to be created before this area becomes available</p>
          <p className="scalar-valuation-panel__empty-body">Model Support Required</p>
          <Button variant="primary" size="m">Create Model Support</Button>
        </div>
      </ValuationPanel>
      <ValuationPanel aria-label="Notes">
        <SegmentedControl fullWidth checkSelected={false} label="Notes" value="valuation" onChange={noop} options={[{ value: 'valuation', label: 'Valuation Notes (2)' }, { value: 'model', label: 'Model Support Notes (1)' }]} />
        <NoteCard compact author="James Hemingway" timestamp="Sep 18, 2025 12:11 PM" dateTime="2025-09-18T12:11" onDelete={noop}>Note test</NoteCard>
        <NoteCard compact author="Olivia Barrand" timestamp="Sep 18, 2025 12:11 PM" dateTime="2025-09-18T12:11" onDelete={noop}>Note test</NoteCard>
        <NoteComposer onToggleFormat={noop} onSave={noop} placeholder="Add a note for the reviewer" />
      </ValuationPanel>
    </ValuationModal>
  );
}

const meta = {
  title: 'Workboard/Valuation Dialog v2',
  component: ValuationModal,
  parameters: { layout: 'fullscreen' },
  args: { open: true, onClose: noop, 'aria-label': 'Valuation', summary: null },
} satisfies Meta<typeof ValuationModal>;
export default meta;
type Story = StoryObj<typeof meta>;

/** workboard-v2 16:1888: the newer dialog, 1308 × 797. */
export const Default: Story = { render: () => <Dialog /> };
