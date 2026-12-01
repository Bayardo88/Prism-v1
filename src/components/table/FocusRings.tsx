import { Children, Fragment, isValidElement, useRef, useState, type ReactElement, type ReactNode, type RefObject } from 'react';
import { cx } from '../../utils/cx.js';
import { useIsomorphicLayoutEffect } from '../../utils/useIsomorphicLayoutEffect.js';

interface Rect { x: number; y: number; w: number; h: number }
interface Region { key: string; rect: Rect }

/** How long an erased ring stays mounted so its exit animation can play (matches `scalar-pending-erase`). */
const EXIT_MS = 420;

function flat(node: ReactNode): ReactElement[] {
  return Children.toArray(node).flatMap((child) => {
    if (!isValidElement(child)) return [];
    if (child.type === Fragment) return flat((child.props as { children?: ReactNode }).children);
    return [child];
  });
}

const pendingOf = (els: ReactElement[], kind: 'c' | 'r') =>
  els.flatMap((el, index) => ((el.props as { pending?: boolean }).pending ? [{ key: `${kind}:${el.key ?? index}`, index }] : []));

const same = (a: Region[], b: Region[]) =>
  a.length === b.length && a.every((r, i) => r.key === b[i]!.key && r.rect.x === b[i]!.rect.x && r.rect.y === b[i]!.rect.y && r.rect.w === b[i]!.rect.w && r.rect.h === b[i]!.rect.h);

/**
 * Focus rings for a Data Entry grid: a brand-blue outline drawn around every `Row` / `ColumnHeader` marked `pending`
 * (a row or column the user just created and still has to fill in). It draws in around the perimeter, rests as a steady
 * outline with a faint tint, and when `pending` goes false it erases itself in the same direction — the task is done.
 * Returns the overlay nodes for the grid to render; they are decorative (`aria-hidden`).
 */
export function useFocusRings(grid: RefObject<HTMLDivElement | null>, head: ReactNode, body: ReactNode): ReactNode {
  const [active, setActive] = useState<Region[]>([]);
  const [leaving, setLeaving] = useState<Region[]>([]);
  const shown = useRef<Region[]>([]);
  const prev = useRef<Region[]>([]);
  const timers = useRef<number[]>([]);
  const cols = pendingOf(flat(head), 'c');
  const rows = pendingOf(flat(body), 'r');
  const wanted = cols.length + rows.length;

  // Measure after every render (cheap: only runs its DOM reads when something is pending or a ring is showing).
  useIsomorphicLayoutEffect(() => {
    const g = grid.current;
    if (!g) return;
    const measure = () => {
      const commit = (next: Region[]) => {
        if (same(shown.current, next)) return;
        shown.current = next;
        setActive(next);
      };
      if (!wanted) { commit([]); return; }
      const gr = g.getBoundingClientRect();
      const rel = (r: DOMRect): Rect => ({ x: r.left - gr.left - g.clientLeft + g.scrollLeft, y: r.top - gr.top - g.clientTop + g.scrollTop, w: r.width, h: r.height });
      const kids = [...g.children] as HTMLElement[];
      const headRow = kids.find((c) => c.classList.contains('scalar-grid__head') && !c.classList.contains('scalar-grid__head--group'));
      const body = kids.filter((c) => !c.classList.contains('scalar-grid__head') && !c.classList.contains('scalar-pending-ring'));
      const last = body[body.length - 1] ?? headRow;
      const next: Region[] = [];
      for (const c of cols) {
        const cell = headRow?.children[c.index] as HTMLElement | undefined;
        if (!cell || !last) continue;
        const a = rel(cell.getBoundingClientRect());
        const bottom = rel(last.getBoundingClientRect());
        next.push({ key: c.key, rect: { x: a.x, y: a.y, w: a.w, h: bottom.y + bottom.h - a.y } });
      }
      for (const r of rows) {
        const el = body[r.index];
        if (el) next.push({ key: r.key, rect: rel(el.getBoundingClientRect()) });
      }
      commit(next);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(g);
    return () => ro.disconnect();
  });

  // A ring whose target is no longer pending stays mounted for its exit, then goes.
  useIsomorphicLayoutEffect(() => {
    const gone = prev.current.filter((p) => !active.some((a) => a.key === p.key));
    prev.current = active;
    if (!gone.length) return;
    setLeaving((cur) => [...cur.filter((l) => !gone.some((g) => g.key === l.key)), ...gone]);
    const t = window.setTimeout(() => setLeaving((cur) => cur.filter((l) => !gone.some((g) => g.key === l.key))), EXIT_MS);
    timers.current.push(t);
  }, [active]);
  useIsomorphicLayoutEffect(() => () => timers.current.forEach(clearTimeout), []);

  const ring = (r: Region, done: boolean) => (
    <div
      key={`${r.key}:${done ? 'done' : 'live'}`}
      role="presentation"
      aria-hidden
      className={cx('scalar-pending-ring', done && 'scalar-pending-ring--done')}
      style={{ left: r.rect.x, top: r.rect.y, width: r.rect.w, height: r.rect.h }}
    >
      <svg width={r.rect.w} height={r.rect.h}>
        <rect x={1} y={1} width={Math.max(0, r.rect.w - 2)} height={Math.max(0, r.rect.h - 2)} pathLength={1} />
      </svg>
    </div>
  );
  return (
    <>
      {active.map((r) => ring(r, false))}
      {leaving.map((r) => ring(r, true))}
    </>
  );
}
