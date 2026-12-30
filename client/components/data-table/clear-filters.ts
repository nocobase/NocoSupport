import type { Table as TableInstance } from '@tanstack/react-table';
import type { DataTableProps } from './data-table.js';

/** Clears the table's own filters and the host's; undefined while there is nothing it could clear. */
export function clearFiltersOf<TData, TValue>(
  table: TableInstance<TData>,
  { onClearFilters }: DataTableProps<TData, TValue>,
): (() => void) | undefined {
  if (!table.getState().columnFilters.length && !onClearFilters)
    return undefined;
  return () => {
    table.resetColumnFilters();
    table.setPageIndex(0);
    onClearFilters?.();
  };
}
