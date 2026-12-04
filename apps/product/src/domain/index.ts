/**
 * The business logic layer: one import for everything a screen may rely on.
 *
 *   import { useValuationContext, can, summaryValue, displayValue, useResource } from '../../domain/index.js';
 *
 * What lives here (see docs/product/business-logic-layer.md):
 *   context / model   which company, date and version a number belongs to (P1–P4)
 *   validation        rules that report, never correct (P7)
 *   display / reporting   empty is not zero, draft is not published (P5, P8)
 *   access            roles, grants and read-only (P8)
 *   state / errors / useResource   the state vocabulary and failures (§5)
 *   jobs              long-running work (§5)
 *   useEditor / useDirtyGuard   the edit cycle and unsaved-work guard (P9)
 *   illustrative-calcs   non-authoritative demo numbers (P6). Import it directly, on purpose.
 *
 * The data-access seam is `data/repository.ts` (createMemoryRepository).
 */
export * from './model.js';
export * from './context.js';
export * from './validation.js';
export * from './display.js';
export * from './reporting.js';
export * from './access.js';
export * from './state.js';
export * from './errors.js';
export * from './jobs.js';
export * from './useResource.js';
export * from './useEditor.js';
export * from './useDirtyGuard.js';
