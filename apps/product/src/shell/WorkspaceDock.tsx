/**
 * The Workspace dock at the foot of company and waterfall pages. Collapsed it
 * is a bar of tabs (Notes, Sheets, Documents); a tab opens the Workspace Drawer.
 *
 * The drawer behaves like the one in the Scalar app (`DraggableDrawer`):
 *  - drag the bar on its top edge to resize it; double-click toggles it open / shut;
 *  - Pop out moves it into its own window, Pop in brings it back;
 *  - full screen / minimise controls sit at the end of the tab strip;
 *  - Alt+↑ grows it, Alt+↓ (or Alt+C) shuts it, Alt+O fills the window;
 *  - it publishes its height as `--app-draggable-drawer-height` on `:root`, and
 *    `DrawerBottomSpacer` reserves that room for content that scrolls under it.
 * Every colour, gap and size is a Prism token; the chrome is `WorkspaceDrawer`.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  ButtonIcon, Icon, Text, WorkspaceDrawer, WorkspaceDrawerTab, color, icons, size, space, zIndex,
} from '@scalar/design-system';
import { SheetsPanel } from './SheetsPanel.js';

export interface DockTab {
  key: string;
  label: string;
  count?: number;
  ai?: boolean;
}

export const DEFAULT_DOCK: DockTab[] = [
  { key: 'notes', label: 'Notes', count: 1 },
  { key: 'sheets', label: 'Sheets' },
  { key: 'documents', label: 'Documents' },
];

/** CSS variable on `:root` carrying the drawer's current height. */
export const DRAWER_HEIGHT_VAR = '--app-draggable-drawer-height';
/** A drag that ends at or below this height (px) shuts the drawer. */
const MIN_OPEN_HEIGHT = 120;
/** Opening a tab lands at this share of the window, as in the app. */
const OPEN_RATIO = 0.6;
/** Alt+↑ / Alt+↓ nudge (px). */
const STEP = 120;

/** Reserves the room the drawer takes, for content that scrolls under it. */
export function DrawerBottomSpacer() {
  return <div aria-hidden="true" style={{ flex: 'none', height: `var(${DRAWER_HEIGHT_VAR}, 0px)` }} />;
}

/** Copy the page's stylesheets into the pop-out so Prism tokens resolve there. */
function syncStyles(win: Window): MutationObserver {
  const copy = (n: Node) => {
    if (n instanceof HTMLLinkElement && n.rel === 'stylesheet') win.document.head.appendChild(n.cloneNode(true));
    if (n instanceof HTMLStyleElement) win.document.head.appendChild(n.cloneNode(true));
  };
  document.head.querySelectorAll('link[rel="stylesheet"], style').forEach(copy);
  const obs = new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach(copy)));
  obs.observe(document.head, { childList: true });
  return obs;
}

/**
 * `children` is the body for every tab; `panels` gives a tab its own body
 * (`{ notes: <NotesPanel/>, documents: <Docs/> }`) and wins over `children`.
 */
export function WorkspaceDock({ tabs = DEFAULT_DOCK, open, children, panels }: {
  tabs?: DockTab[];
  open?: string;
  children?: ReactNode;
  panels?: Partial<Record<string, ReactNode>>;
}) {
  const [active, setActive] = useState<string | undefined>(open);
  const [height, setHeight] = useState<number>(() => Math.round(window.innerHeight * OPEN_RATIO));
  const [full, setFull] = useState(false);
  const [popped, setPopped] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<Window | null>(null);
  const popBox = useRef<HTMLDivElement | null>(null);
  const obsRef = useRef<MutationObserver | null>(null);
  const drag = useRef<{ y: number; h: number } | null>(null);

  useEffect(() => setActive(open), [open]);

  const isOpen = active !== undefined;
  const shut = useCallback(() => { setActive(undefined); setFull(false); }, []);
  const openTab = useCallback((key?: string) => {
    setActive((cur) => cur ?? key ?? tabs[0]?.key);
    setHeight((h) => (h < MIN_OPEN_HEIGHT ? Math.round(window.innerHeight * OPEN_RATIO) : h));
  }, [tabs]);

  /* Publish the height; clear it on unmount. A popped-out drawer takes no room here. */
  useEffect(() => {
    const px = !isOpen || popped ? (rootRef.current?.offsetHeight ?? 0) : full ? window.innerHeight : height;
    document.documentElement.style.setProperty(DRAWER_HEIGHT_VAR, `${px}px`);
  }, [isOpen, popped, full, height]);
  useEffect(() => () => { document.documentElement.style.removeProperty(DRAWER_HEIGHT_VAR); }, []);

  /* Alt+↑ / Alt+↓ / Alt+C / Alt+O — the app's drawer shortcuts. */
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === 'ArrowUp') { e.preventDefault(); openTab(); setHeight((h) => Math.min(window.innerHeight, (isOpen ? h : 0) + STEP)); }
      else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 'c') { e.preventDefault(); shut(); }
      else if (e.key.toLowerCase() === 'o') { e.preventDefault(); openTab(); setFull(false); setHeight(window.innerHeight - 100); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, openTab, shut]);

  /* Resize by dragging the bar. Pointer capture keeps the drag alive off the bar. */
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, h: isOpen ? height : (rootRef.current?.offsetHeight ?? 0) };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const next = Math.min(window.innerHeight, d.h + (d.y - e.clientY));
    if (next <= MIN_OPEN_HEIGHT) { if (isOpen) shut(); return; }
    openTab();
    setFull(false);
    setHeight(next);
  };
  const onUp = () => { drag.current = null; };
  const onBarKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); openTab(); setHeight((h) => Math.min(window.innerHeight, (isOpen ? h : 0) + STEP)); }
    if (e.key === 'ArrowDown') { e.preventDefault(); setHeight((h) => (h - STEP <= MIN_OPEN_HEIGHT ? (shut(), h) : h - STEP)); }
  };
  const toggle = () => (isOpen ? shut() : openTab());

  /* Pop out / pop in. */
  const popIn = useCallback(() => {
    obsRef.current?.disconnect();
    obsRef.current = null;
    if (popRef.current && !popRef.current.closed) popRef.current.close();
    popRef.current = null;
    popBox.current = null;
    setPopped(false);
  }, []);
  const popOut = () => {
    const win = window.open('', 'DrawerPopout', 'width=900,height=700,menubar=no,toolbar=no,location=no,status=no');
    if (!win) return;
    win.document.title = document.title;
    obsRef.current = syncStyles(win);
    Object.assign(win.document.body.style, { margin: '0', height: '100%' });
    win.document.documentElement.style.height = '100%';
    win.document.body.className = document.body.className;
    const box = win.document.createElement('div');
    box.style.height = '100%';
    win.document.body.appendChild(box);
    win.addEventListener('beforeunload', popIn);
    popRef.current = win;
    popBox.current = box;
    openTab();
    setPopped(true);
  };
  /* Close the pop-out when the screen goes away, as the app does on navigation. */
  useEffect(() => () => { obsRef.current?.disconnect(); popRef.current?.close(); }, []);

  const tabEls = tabs.map((t) => (
    <WorkspaceDrawerTab
      key={t.key}
      label={t.label}
      count={t.count}
      ai={t.ai}
      active={t.key === active}
      onClick={() => { if (t.key === active && !popped) shut(); else { setActive(t.key); openTab(t.key); } }}
    />
  ));

  const body = active ? (panels?.[active] ?? (active === 'sheets' ? <SheetsPanel /> : children)) : null;

  const controls = (
    <div style={{ position: 'absolute', top: 0, right: 0, zIndex: zIndex.drawer, display: 'flex', alignItems: 'center', gap: space.xs, padding: space.xs }}>
      {popped ? (
        <ButtonIcon variant="tertiary" size="xs" label="Pop in" onClick={popIn}
          icon={<Icon size="s" tone="secondary"><icons.OpenInNew style={{ transform: 'rotate(180deg)', transformOrigin: 'center' }} /></Icon>} />
      ) : (
        <ButtonIcon variant="tertiary" size="xs" label="Pop out to window" onClick={popOut}
          icon={<Icon size="s" tone="secondary"><icons.OpenInNew /></Icon>} />
      )}
      {!popped && isOpen && !full && (
        <ButtonIcon variant="tertiary" size="xs" label="Full screen" onClick={() => setFull(true)}
          icon={<Icon size="s" tone="secondary"><icons.Fullscreen /></Icon>} />
      )}
      {!popped && isOpen && (
        <ButtonIcon variant="tertiary" size="xs" label="Minimise" onClick={shut}
          icon={<Icon size="s" tone="secondary"><icons.Close /></Icon>} />
      )}
    </div>
  );

  const drawer = (
    <div style={{ position: 'relative', ...(popped ? { height: '100%' } : full ? { flex: '1 1 auto', minHeight: 0 } : {}) }}>
      <WorkspaceDrawer
        tabs={tabEls}
        docked={!isOpen}
        style={popped ? { height: '100%' } : isOpen ? { height: full ? '100%' : height } : undefined}
      >
        {body}
      </WorkspaceDrawer>
      {controls}
    </div>
  );

  if (popped && popBox.current) {
    return (
      <>
        <div role="status" style={{ display: 'flex', alignItems: 'center', gap: space.m, padding: `${space.xs} ${space.l}`, background: color.bg.surface, borderTop: `1px solid ${color.stroke.divider}` }}>
          <Text step="s" tone="secondary">The workspace drawer is open in a separate window.</Text>
          <ButtonIcon variant="tertiary" size="xs" label="Pop in" onClick={popIn}
            icon={<Icon size="s" tone="secondary"><icons.OpenInNew style={{ transform: 'rotate(180deg)', transformOrigin: 'center' }} /></Icon>} />
        </div>
        {createPortal(drawer, popBox.current)}
      </>
    );
  }

  const shell: CSSProperties = full
    ? { position: 'fixed', inset: 0, zIndex: zIndex.drawer, display: 'flex', flexDirection: 'column', background: color.bg.surface }
    : { position: 'sticky', bottom: 0, zIndex: zIndex.drawer, background: color.bg.surface };

  return (
    <div ref={rootRef} style={shell} data-workspace-dock={isOpen ? 'open' : 'docked'}>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a focusable window splitter: pointer drag, double-click and arrow keys are its contract */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize workspace drawer"
        aria-valuenow={isOpen ? Math.round(full ? window.innerHeight : height) : 0}
        aria-valuemin={0}
        aria-valuemax={window.innerHeight}
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a focusable separator is the WAI-ARIA window splitter pattern
        tabIndex={0}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDoubleClick={toggle}
        onKeyDown={onBarKey}
        style={{ height: size.divider.pinned, flex: 'none', cursor: 'row-resize', touchAction: 'none', background: color.stroke.control }}
      />
      {drawer}
    </div>
  );
}
