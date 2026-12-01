import { Fragment, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { checkA11y } from '../../test/render.js';
import { ColumnHeader, DataGrid, Row } from './index.js';

/** The rings drawn for pending rows and columns. jsdom has no layout, so geometry is stubbed. */
const rings = (c: Element) => [...c.querySelectorAll('.scalar-pending-ring')];
const live = (c: Element) => rings(c).filter((r) => !r.classList.contains('scalar-pending-ring--done'));

let observers: Array<() => void> = [];

beforeEach(() => {
  observers = [];
  vi.stubGlobal('ResizeObserver', class {
    constructor(cb: () => void) { observers.push(cb); }
    observe() {}
    disconnect() {}
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const w = this.classList.contains('scalar-column-header') ? 80 : 400;
    return { x: 0, y: 0, left: 0, top: 0, width: w, height: 26, right: w, bottom: 26, toJSON: () => ({}) } as DOMRect;
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Grid({ pendingRow = false, pendingCol = false }: { pendingRow?: boolean; pendingCol?: boolean }) {
  return (
    <DataGrid
      entry
      label="Cap table"
      head={
        <>
          <ColumnHeader tone="subtle">Security</ColumnHeader>
          <Fragment>
            <ColumnHeader tone="subtle" key="a" pending={pendingCol}>Series A</ColumnHeader>
          </Fragment>
        </>
      }
    >
      <Fragment>
        <Row key="r1" aria-label="Shares"><span role="rowheader">Shares</span><span role="cell">1</span></Row>
      </Fragment>
      <Row aria-label="Price" pending={pendingRow}><span role="rowheader">Price</span><span role="cell">$1</span></Row>
    </DataGrid>
  );
}

describe('focus rings (pending Row / ColumnHeader)', () => {
  it('draws nothing when nothing is pending', () => {
    const { container } = render(<Grid />);
    expect(rings(container)).toHaveLength(0);
  });

  it('outlines a pending row and marks it with data-pending', () => {
    const { container } = render(<Grid pendingRow />);
    expect(live(container)).toHaveLength(1);
    expect(container.querySelector('[data-pending]')?.getAttribute('aria-label')).toBe('Price');
  });

  it('outlines a pending column from its header to the last row', () => {
    const { container } = render(<Grid pendingCol />);
    const ring = live(container)[0] as HTMLElement;
    expect(ring).toBeTruthy();
    expect(ring.style.width).toBe('80px');
    expect(ring.querySelector('rect')).toBeTruthy();
  });

  it('draws a ring per pending row and column', () => {
    const { container } = render(<Grid pendingRow pendingCol />);
    expect(live(container)).toHaveLength(2);
  });

  it('keeps the ring decorative: hidden from assistive technology, no axe violations', async () => {
    const { container } = render(<Grid pendingRow pendingCol />);
    for (const r of rings(container)) {
      expect(r.getAttribute('aria-hidden')).toBe('true');
      expect(r.getAttribute('role')).toBe('presentation');
    }
    expect((await checkA11y(container)).violations).toEqual([]);
  });

  it('erases the ring (done state) when pending ends, then removes it', () => {
    vi.useFakeTimers();
    function Toggle() {
      const [pending, setPending] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setPending(false)}>done</button>
          <Grid pendingRow={pending} />
        </>
      );
    }
    const { container, getByText } = render(<Toggle />);
    expect(live(container)).toHaveLength(1);
    act(() => { getByText('done').click(); });
    expect(live(container)).toHaveLength(0);
    expect(container.querySelectorAll('.scalar-pending-ring--done')).toHaveLength(1);
    act(() => { vi.advanceTimersByTime(500); });
    expect(rings(container)).toHaveLength(0);
  });

  it('re-measures when the grid resizes and when its rows change', () => {
    const { container, rerender } = render(<Grid pendingRow />);
    act(() => { observers.forEach((cb) => cb()); });
    expect(live(container)).toHaveLength(1);
    rerender(<Grid pendingRow pendingCol />);
    expect(live(container)).toHaveLength(2);
  });

  it('clears timers on unmount without error', () => {
    vi.useFakeTimers();
    const { unmount, rerender } = render(<Grid pendingRow />);
    rerender(<Grid />);
    expect(() => { unmount(); vi.advanceTimersByTime(500); }).not.toThrow();
  });
});
