/**
 * "Removed. Undo." for a removal that is cheap to reverse (a mapping, a recipient, a comparable company).
 * Destructive, hard-to-reverse actions use ConfirmationDialog instead (audit G5).
 *
 *   const undo = useUndoToast();
 *   remove(); undo.notify('Mapping removed', () => restore());
 *   …
 *   {undo.viewport}
 */
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { Button, Toast, ToastViewport, space } from '@scalar/design-system';

const SHOW_MS = 8000;

export function useUndoToast(): { notify: (text: string, undo: () => void) => void; viewport: ReactElement } {
  const [item, setItem] = useState<{ id: number; text: string; undo: () => void } | null>(null);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const notify = (text: string, undo: () => void) => {
    window.clearTimeout(timer.current);
    setItem({ id: Date.now(), text, undo });
    timer.current = window.setTimeout(() => setItem(null), SHOW_MS);
  };
  const close = () => { window.clearTimeout(timer.current); setItem(null); };

  const viewport = (
    <ToastViewport aria-label="Notifications">
      {item && (
        <Toast key={item.id} tone="info" onDismiss={close}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: space.s }}>
            {item.text}
            <Button variant="tertiary" size="s" onClick={() => { item.undo(); close(); }}>Undo</Button>
          </span>
        </Toast>
      )}
    </ToastViewport>
  );
  return { notify, viewport };
}
