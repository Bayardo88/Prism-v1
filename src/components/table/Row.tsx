import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cx } from '../../utils/cx.js';

export type RowType = 'readable' | 'input' | 'data' | 'total' | 'divider';

export interface RowProps extends HTMLAttributes<HTMLDivElement> {
  children?: ReactNode;
  type?: RowType;
  /** Alternating background. Apply on odd rows only. */
  zebra?: boolean;
  /** A grouped run of rows under a group header. */
  group?: boolean;
  /** The row is the current selection (e.g. its row actions are open). */
  selected?: boolean;
  /** A row the user just created and still has to fill in: a `DataGrid` outlines it in brand blue until this goes false. */
  pending?: boolean;
}

/**
 * Row — one line of the data grid.
 *
 * Figma models this as two sets, Row-reading and Row-input, which differ only
 * in whether the editing affordances are suppressed. Here that is the `type` of
 * the cells inside the row, so one component covers both: use `type="readable"`
 * for locked periods and published figures.
 *
 * Both sets are composed from Cell — change Cell, not this.
 *
 * Accessibility: `role="row"` — place it directly inside a `DataGrid` (an ARIA
 * `table`). `selected` sets `aria-selected` on the row. The `divider` type is a
 * presentational rule (`role="presentation"`), not a row of the table.
 */
export const Row = forwardRef<HTMLDivElement, RowProps>(function Row(
  { children, type = 'readable', zebra, group, selected, pending, className, ...rest },
  ref,
) {
  if (type === 'divider') {
    return <div ref={ref} role="presentation" className={cx('scalar-row', 'scalar-row--divider', className)} {...rest} />;
  }
  return (
    <div
      ref={ref}
      role="row"
      aria-selected={selected || undefined}
      data-pending={pending || undefined}
      className={cx(
        'scalar-row',
        type === 'total' && 'scalar-row--total',
        group && 'scalar-row--group',
        zebra && 'scalar-row--zebra',
        selected && 'scalar-row--selected',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
});
