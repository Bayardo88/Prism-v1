/**
 * The connection state, said plainly (docs/backend/README.md). Shown above a screen that
 * reads from the backend:
 *   - lost: the last data stays on screen (or the screen's built-in sample data, if nothing
 *     was loaded yet); Retry, or switch to demo data (read only).
 *   - demo: the snapshot is read only, so nothing can be saved.
 */
import { Banner, Button, space } from '@scalar/design-system';
import { useBackend } from '../data/backend.js';

export function ConnectionBanner({ hasData }: { hasData: boolean }) {
  const { mode, status, retry, switchToDemo } = useBackend();
  if (mode === 'static') {
    return <Banner tone="info" title="Demo data: this version is read-only, so edits are not saved." />;
  }
  if (status === 'lost') {
    return (
      <Banner
        tone="negative"
        title={hasData
          ? 'The backend is not reachable. You are seeing the last data loaded; edits cannot be saved.'
          : 'The backend is not reachable. You are seeing built-in sample data; edits cannot be saved.'}
        action={(
          <span style={{ display: 'inline-flex', gap: space.s }}>
            <Button variant="secondary" size="s" onClick={retry}>Retry</Button>
            <Button variant="secondary" size="s" onClick={switchToDemo}>Switch to demo data</Button>
          </span>
        )}
      />
    );
  }
  return null;
}
