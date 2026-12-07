/**
 * Approach and scenario weighting from the backend (the same panel as `WeightingPanel`,
 * fed by the repository). Edits go to the backend; the response carries the recomputed
 * summary, and a refused write leaves the figures as they were (nothing appears to save).
 * Off-total weights are reported by the engine, in words, never rescaled (P7).
 */
import {
  Banner, ColumnHeader, DataGrid, GridValueCell, Heading, Row, RowLabelCell, Switch, space,
} from '@scalar/design-system';
import { parseNumber } from '../../domain/index.js';
import type { BackendValuation } from '../../data/useBackendValuation.js';
import { EditCell } from '../../shell/EditCell.js';
import { percent } from './backendData.js';

const PERCENT = 100;
/** "60" or "60.0%" → 0.6. Blank clears the weight. */
const toFraction = (text: string): number | null | undefined => {
  if (text.trim() === '') return null;
  const n = parseNumber(text);
  return n === undefined ? undefined : n / PERCENT;
};

export function BackendWeighting({ bv }: { bv: BackendValuation }) {
  const { dto, readOnly, error, saving } = bv;
  if (!dto) return null;
  const approachIssue = dto.issues.find((i) => i.code === 'approach-weights');
  const scenarioIssue = dto.issues.find((i) => i.code === 'scenario-probabilities');
  const writeError = error && error.kind !== 'unavailable' && error.kind !== 'not-found' ? error : undefined;
  const fieldError = (name: string) => writeError?.fields?.[name]?.[0] ?? null;

  return (
    <section aria-labelledby="weighting-heading" aria-busy={saving} style={{ display: 'flex', flexDirection: 'column', gap: space.m, width: '60%' }}>
      <Heading level={2} step="s" id="weighting-heading">Weighting</Heading>
      {dto.issues.length > 0 && (
        <Banner tone="warning" title="The weights do not total 100%. The concluded value can't be relied on until they do." issues={dto.issues.map((i) => ({ label: i.message }))} />
      )}
      {writeError && !writeError.fields && <Banner tone="negative" title={writeError.message} />}
      <DataGrid entry
        label="Approach weighting"
        head={(
          <>
            <ColumnHeader grow={2}>Approach</ColumnHeader>
            <ColumnHeader numeric>Weight</ColumnHeader>
            <ColumnHeader>Calibration</ColumnHeader>
            <ColumnHeader>In summary</ColumnHeader>
          </>
        )}
      >
        {dto.approaches.map((a, i) => (
          <Row key={a.id} aria-label={a.name} zebra={i % 2 === 1}>
            <RowLabelCell>{a.name}</RowLabelCell>
            {a.calibrated
              ? <GridValueCell state="not-applicable">—</GridValueCell>
              : (
                <EditCell
                  label={`${a.name} weight`}
                  value={percent(a.weights[0]?.weight ?? null) ?? ''}
                  onCommit={(t) => { const f = toFraction(t); if (f !== undefined) void bv.saveApproach(a.id, { weight: f }); }}
                  error={approachIssue?.message ?? fieldError('weight')}
                  readOnly={readOnly}
                />
              )}
            <GridValueCell>
              <Switch
                size="s"
                checked={a.calibrated}
                disabled={readOnly}
                onChange={(e) => { void bv.saveApproach(a.id, { calibrated: e.currentTarget.checked }); }}
              >
                {`Use ${a.name} for calibration only`}
              </Switch>
            </GridValueCell>
            <GridValueCell>{a.calibrated ? 'Reference only — excluded' : 'Included'}</GridValueCell>
          </Row>
        ))}
      </DataGrid>

      <DataGrid entry
        label="Allocation scenario weighting"
        head={(
          <>
            <ColumnHeader grow={2}>Allocation scenario</ColumnHeader>
            <ColumnHeader numeric>Weighting/Probability</ColumnHeader>
          </>
        )}
      >
        {dto.scenarios.map((s, i) => (
          <Row key={s.id} aria-label={s.method} zebra={i % 2 === 1}>
            <RowLabelCell>{s.method}</RowLabelCell>
            <EditCell
              label={`${s.method} scenario weighting`}
              value={percent(s.probability) ?? ''}
              onCommit={(t) => { const f = toFraction(t); if (f !== undefined) void bv.saveScenario(s.id, { probability: f }); }}
              error={scenarioIssue?.message ?? fieldError('probability')}
              readOnly={readOnly}
            />
          </Row>
        ))}
      </DataGrid>
    </section>
  );
}
