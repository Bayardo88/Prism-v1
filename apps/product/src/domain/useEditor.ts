/**
 * The edit cycle every product editor follows (domain-logic.md §5, P7, P9):
 *
 *   viewing → (edit) dirty → (Save) validationError | saving → saved
 *
 *   const ed = useEditor(() => rowsFor(company), { validate: issuesOf });
 *   ed.update((rows) => …);          // marks the page dirty
 *   ed.save();                       // validates first; errors stay on screen
 *   <ToolbarSave state={ed.saveState} onClick={ed.save} />
 *   {ed.showErrors && ed.issues.length > 0 && <Banner tone="negative" issues={ed.issues} … />}
 *   {ed.guard.dialog}
 *
 * Validation reports, it never corrects. Saving always goes through `saving` before
 * `saved`, so the screen only ever claims what has been acknowledged.
 *
 * With `onSave` the document is sent to the server (the repository): Save waits for its
 * answer, reaches `saved` only when the server acknowledged, and a refusal leaves the page
 * dirty with the server's reasons listed (`issues`) and, for a stale revision, `conflict`
 * set so the screen can offer Reload instead of overwriting. Without `onSave` the Save is
 * simulated, as the prototype's screens still without a backend do.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BannerIssue, SaveStateValue } from '@scalar/design-system';
import type { SaveOutcome } from '../../../core/build/index.js';
import { useDirtyGuard, type DirtyGuard, type DirtyGuardOptions } from './useDirtyGuard.js';

export interface EditorOptions<T> {
  /** Every problem with the current data, in words. Empty when it can be saved. */
  validate?: (data: T) => BannerIssue[];
  /** Start dirty (Figma states drawn mid-edit). */
  initiallyDirty?: boolean;
  /** Read-only: edits are ignored and Save is off (auditor view). */
  readOnly?: boolean;
  guard?: Omit<DirtyGuardOptions, 'onDiscard'>;
  /** Send the document to the server. Resolve with `outcomeFromResult(result)`. */
  onSave?: (data: T) => Promise<SaveOutcome>;
}

export interface Editor<T> {
  data: T;
  update: (fn: (cur: T) => T) => void;
  dirty: boolean;
  saveState: SaveStateValue;
  issues: BannerIssue[];
  /** Errors are shown once Save has been tried, and stay until fixed. */
  showErrors: boolean;
  /** The document changed on the server since it was read. Offer Reload; do not save over it. */
  conflict: boolean;
  /** The last save failed in a way a retry could fix (an outage). */
  retryable: boolean;
  save: () => boolean;
  guard: DirtyGuard;
}

const SAVE_DELAY = 350;

export function useEditor<T>(initial: () => T, opts: EditorOptions<T> = {}): Editor<T> {
  const [data, setData] = useState<T>(initial);
  const [dirty, setDirty] = useState(Boolean(opts.initiallyDirty));
  const [saving, setSaving] = useState(false);
  const [savedOnce, setSavedOnce] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [serverIssues, setServerIssues] = useState<BannerIssue[]>([]);
  const [conflict, setConflict] = useState(false);
  const [retryable, setRetryable] = useState(false);
  const timer = useRef<number>();
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; window.clearTimeout(timer.current); }, []);

  const { validate } = opts;
  const localIssues = useMemo(() => validate?.(data) ?? [], [data, validate]);
  const issues = useMemo(() => [...localIssues, ...serverIssues], [localIssues, serverIssues]);
  const guard = useDirtyGuard(dirty, { ...opts.guard, onDiscard: () => { setData(initial()); setDirty(false); } });

  const update = (fn: (cur: T) => T) => {
    if (opts.readOnly) return;
    setData(fn);
    setDirty(true);
    setSavedOnce(false);
    // Editing again answers what the server said: its reasons go until the next Save.
    setServerIssues([]);
    setConflict(false);
  };

  const save = () => {
    if (opts.readOnly || saving) return false;
    // Only what the page itself finds wrong stops a send; the server's last answer must not, or a retry after an outage could never go.
    if (localIssues.length) { setShowErrors(true); return false; }
    setShowErrors(false);
    setServerIssues([]);
    setSaving(true);
    if (!opts.onSave) {
      timer.current = window.setTimeout(() => { setSaving(false); setDirty(false); setSavedOnce(true); }, SAVE_DELAY);
      return true;
    }
    void opts.onSave(data).then((outcome) => {
      if (!mounted.current) return;
      setSaving(false);
      if (outcome.ok) {
        setDirty(false); setSavedOnce(true); setServerIssues([]); setConflict(false); setRetryable(false);
        return;
      }
      setServerIssues(outcome.issues.map((label) => ({ label })));
      setConflict(outcome.conflict);
      setRetryable(outcome.retryable);
      setShowErrors(true);
    });
    return true;
  };

  const saveState: SaveStateValue = saving ? 'saving' : dirty ? 'unsaved' : savedOnce ? 'saved' : 'no-changes';
  return { data, update, dirty, saveState, issues, showErrors: showErrors && issues.length > 0, conflict, retryable, save, guard };
}
