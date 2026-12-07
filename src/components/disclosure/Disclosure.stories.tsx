import { useRef, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Accordion, AccordionItem, DataReviewCard, Drawer, WorkspaceDrawer, WorkspaceDrawerTab } from './index.js';
import { Button } from '../button/Button.js';
import { ButtonIcon } from '../button/ButtonIcon.js';
import { color, size, space } from '../../tokens/index.js';
import { Icon } from '../icon/Icon.js';
import { Close, Document, Expand, Sparkle } from '../icon/glyphs.js';

const meta = {
  title: 'Overlays/Accordion',
  component: Accordion,
  tags: ['autodocs'],
  args: { type: 'multiple' },
  argTypes: { type: { control: 'inline-radio', options: ['single', 'multiple'] } },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Accordion>;
export default meta;
type Story = StoryObj<typeof meta>;

const items = (
  <>
    <AccordionItem value="income" title="Income approach">Discounted cash flow using a 12.5% discount rate.</AccordionItem>
    <AccordionItem value="market" title="Market approach">Guideline public companies, median EV/Revenue of 4.2x.</AccordionItem>
    <AccordionItem value="cost" title="Cost approach" disabled>Not applicable for this company.</AccordionItem>
  </>
);

/** Up/Down move between headers, Home/End jump, Enter or Space toggles. */
export const Multiple: Story = { args: { defaultValue: ['income'] }, render: (args) => <div style={{ width: 480 }}><Accordion {...args}>{items}</Accordion></div> };
export const Single: Story = { args: { type: 'single', defaultValue: ['market'] }, render: (args) => <div style={{ width: 480 }}><Accordion {...args}>{items}</Accordion></div> };
export const Standalone: Story = {
  render: () => <div style={{ width: 480 }}><AccordionItem title="Methodology notes" defaultOpen>Notes captured by the analyst.</AccordionItem></div>,
};

export const DrawerStory: StoryObj<typeof Drawer> = {
  name: 'Drawer',
  parameters: { layout: 'fullscreen', docs: { story: { inline: false, iframeHeight: 420 } } },
  render: function Render() {
    const [open, setOpen] = useState(true);
    return (
      <div style={{ padding: 'var(--space-l)' }}>
        <Button onClick={() => setOpen(true)}>Open drawer</Button>
        <Drawer
          open={open}
          onClose={() => setOpen(false)}
          title="Document details"
          footer={<><Button variant="tertiary" onClick={() => setOpen(false)}>Close</Button><Button>Download</Button></>}
        >
          <p>Q3 2026 financials.xlsx, uploaded by Alex Rivera.</p>
        </Drawer>
      </div>
    );
  },
};

export const DrawerLeft: StoryObj<typeof Drawer> = {
  name: 'Drawer (left)',
  parameters: { layout: 'fullscreen', docs: { story: { inline: false, iframeHeight: 420 } } },
  render: () => <Drawer open onClose={() => undefined} side="left" title="Filters"><p>Filter options.</p></Drawer>,
};

export const DrawerBottom: StoryObj<typeof Drawer> = {
  name: 'Drawer (bottom)',
  parameters: { layout: 'fullscreen', docs: { story: { inline: false, iframeHeight: 420 } } },
  render: () => <Drawer open onClose={() => undefined} side="bottom" title="Activity"><p>Recent activity.</p></Drawer>,
};

export const DrawerNonModal: StoryObj<typeof Drawer> = {
  name: 'Drawer (non-modal)',
  parameters: { layout: 'fullscreen', docs: { story: { inline: false, iframeHeight: 420 } } },
  render: () => <Drawer open modal={false} onClose={() => undefined} title="Comments"><p>No scrim; the page stays interactive.</p></Drawer>,
};

/** Left/Right and Home/End move between tabs. */
export const Workspace: StoryObj<typeof WorkspaceDrawer> = {
  name: 'WorkspaceDrawer',
  parameters: { layout: 'padded' },
  render: function Render() {
    const [tab, setTab] = useState('docs');
    return (
      <div style={{ width: 640 }}>
        <WorkspaceDrawer
          expanded
          tabs={
            <>
              <WorkspaceDrawerTab label="Documents" count={4} icon={<Icon size="s" tone="inherit"><Document /></Icon>} active={tab === 'docs'} onClick={() => setTab('docs')} />
              <WorkspaceDrawerTab label="Ask Scalar" ai icon={<Icon size="s" tone="inherit"><Sparkle /></Icon>} active={tab === 'ai'} onClick={() => setTab('ai')} />
            </>
          }
        >
          {tab === 'docs' ? 'Four documents attached.' : 'Ask a question about this company.'}
        </WorkspaceDrawer>
      </div>
    );
  },
};

/**
 * The product's dock (`apps/product/src/shell/WorkspaceDock.tsx`) wraps this drawer with the
 * behaviour of the Scalar app's drawer: drag the bar on its top edge to resize, double-click to
 * open or shut, arrow keys on the bar, full screen and minimise at the end of the strip, plus
 * pop-out to a window and the Alt+↑ / Alt+↓ / Alt+O shortcuts. Height is published as
 * `--app-draggable-drawer-height`. This story shows the resize, tabs and controls.
 */
export const WorkspaceResizable: StoryObj<typeof WorkspaceDrawer> = {
  name: 'WorkspaceDrawer (resizable)',
  parameters: { layout: 'padded', docs: { story: { inline: false, iframeHeight: 460 } } },
  render: function Render() {
    const [tab, setTab] = useState<string | undefined>('docs');
    const [height, setHeight] = useState(240);
    const drag = useRef<{ y: number; h: number } | null>(null);
    const tabs = (
      <>
        <WorkspaceDrawerTab label="Documents" count={4} icon={<Icon size="s" tone="inherit"><Document /></Icon>} active={tab === 'docs'} onClick={() => setTab(tab === 'docs' ? undefined : 'docs')} />
        <WorkspaceDrawerTab label="Ask Scalar" ai icon={<Icon size="s" tone="inherit"><Sparkle /></Icon>} active={tab === 'ai'} onClick={() => setTab(tab === 'ai' ? undefined : 'ai')} />
      </>
    );
    return (
      <div style={{ width: 640, background: color.bg.surface }}>
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a focusable window splitter */}
        <div
          role="separator" aria-orientation="horizontal" aria-label="Resize workspace drawer"
          aria-valuenow={height} aria-valuemin={0} aria-valuemax={600}
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a focusable separator is the WAI-ARIA window splitter
          tabIndex={0}
          style={{ height: size.divider.pinned, cursor: 'row-resize', touchAction: 'none', background: color.stroke.control }}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, h: height }; }}
          onPointerMove={(e) => { if (drag.current) setHeight(Math.max(120, Math.min(600, drag.current.h + drag.current.y - e.clientY))); }}
          onPointerUp={() => { drag.current = null; }}
          onKeyDown={(e) => { if (e.key === 'ArrowUp') setHeight((h) => Math.min(600, h + 40)); if (e.key === 'ArrowDown') setHeight((h) => Math.max(120, h - 40)); }}
        />
        <div style={{ position: 'relative' }}>
          <WorkspaceDrawer tabs={tabs} docked={!tab} style={tab ? { height } : undefined}>
            {tab === 'docs' ? 'Four documents attached.' : 'Ask a question about this company.'}
          </WorkspaceDrawer>
          <div style={{ position: 'absolute', top: 0, right: 0, zIndex: 1, display: 'flex', gap: space.xs, padding: space.xs }}>
            <ButtonIcon variant="tertiary" size="xs" label="Full screen" onClick={() => { setTab((t) => t ?? 'docs'); setHeight(600); }} icon={<Icon size="s" tone="secondary"><Expand /></Icon>} />
            <ButtonIcon variant="tertiary" size="xs" label="Minimise" onClick={() => setTab(undefined)} icon={<Icon size="s" tone="secondary"><Close /></Icon>} />
          </div>
        </div>
      </div>
    );
  },
};

export const WorkspaceDocked: StoryObj<typeof WorkspaceDrawer> = {
  name: 'WorkspaceDrawer (docked)',
  parameters: { layout: 'padded' },
  render: () => (
    <div style={{ width: 640 }}>
      <WorkspaceDrawer docked tabs={<><WorkspaceDrawerTab label="Documents" count={4} /><WorkspaceDrawerTab label="Ask Scalar" ai /></>} />
    </div>
  ),
};

export const ReviewCard: StoryObj<typeof DataReviewCard> = {
  name: 'DataReviewCard',
  parameters: { layout: 'padded' },
  render: function Render() {
    const [selected, setSelected] = useState(false);
    return (
      <div style={{ width: 480 }}>
        <DataReviewCard
          title="Revenue FY2025"
          sourceFile="Q4-financials.pdf"
          quote="Total net revenue for the year was $42.3 million."
          rationale="Matches the income statement on page 4."
          selected={selected}
          onSelect={() => setSelected(!selected)}
          onAccept={() => undefined}
          onReject={() => undefined}
        />
      </div>
    );
  },
};

export const ReviewCardReadOnly: StoryObj<typeof DataReviewCard> = {
  name: 'DataReviewCard (read only)',
  parameters: { layout: 'padded' },
  render: () => <div style={{ width: 480 }}><DataReviewCard title="EBITDA FY2025" quote="Adjusted EBITDA was $8.1 million." /></div>,
};
