/**
 * The state vocabulary every asynchronous or editable surface is in
 * (domain-logic.md §5). A screen is in exactly one of these at a time and
 * renders the DS component the table names. Naming it in code keeps the
 * repository, jobs and error mapping in this layer speaking the same language
 * as the screens.
 */
export type AsyncState =
  | 'loading'
  | 'empty'
  | 'ready'
  | 'dirty'
  | 'saving'
  | 'saved'
  | 'validationError'
  | 'serverError'
  | 'forbidden'
  | 'stale';

/** The DS component each state is shown with (the §5 table, as data). */
export const STATE_SURFACE: Readonly<Record<AsyncState, string>> = {
  loading: 'Spinner / Skeleton',
  empty: 'EmptyState (offer the action that fills it)',
  ready: 'The content',
  dirty: 'SaveState state="unsaved" + useDirtyGuard',
  saving: 'SaveState state="saving"',
  saved: 'SaveState state="saved"',
  validationError: 'Banner tone="negative" issues + InCellControl state="error"',
  serverError: 'SaveState state="error" or a negative Banner with retry',
  forbidden: 'EmptyState saying the user has no access (never an empty list)',
  stale: 'DataFreshness state="stale"',
};

/** States that mean "do not show data as if it were current". */
export const isSettled = (s: AsyncState) => s !== 'loading' && s !== 'saving';
