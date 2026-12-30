import type { Column, Table as TableInstance } from '@tanstack/react-table';
import { ListFeedbackActions } from '#components/list-feedback';
import type { ListState } from '@nocobase/app-client';
import type { DataTableProps } from './data-table.js';
import { DataTableConditionFilter } from './conditions.js';
import { DataTableSearch } from './search.js';
import { DataTableFilterSheet, DataTableInlineFilters } from './filters.js';
import { DataTableSortMenu } from './sort-menu.js';
import { clearFiltersOf } from './clear-filters.js';

export function DataTableToolbar<TData, TValue>({
  options,
  table,
  phone,
  cards,
  state,
}: {
  options: DataTableProps<TData, TValue>;
  table: TableInstance<TData>;
  phone: boolean;
  cards: boolean;
  state: ListState;
}) {
  const {
    toolbar,
    filters,
    filterCount = 0,
    views,
    search,
    searchBox,
    conditions,
  } = options;
  // Nothing to search in a list its host reports as truly empty. A state the table derived itself may hide a search
  // the host never declared, so the controls stay then.
  const hideControls = state === 'empty' && options.listState === 'empty';
  const phoneSort = cards && !hideControls ? sortMenu(table, options) : null;
  const actions = feedbackActions(table, state, options, phone);
  const extension = views?.renderToolbar({ phone });
  const searchNode = hideControls
    ? undefined
    : (search ?? (searchBox ? <DataTableSearch {...searchBox} /> : undefined));

  const visible =
    toolbar ||
    actions ||
    searchNode !== undefined ||
    (filters !== undefined && !hideControls) ||
    (conditions !== undefined && !hideControls) ||
    extension?.start != null ||
    extension?.end != null ||
    phoneSort;
  if (!visible) return null;
  return (
    // One row on every width (ui-rules.md T1.13): the search box takes the remaining width, then the filters (or the
    // phone's Filters button) and the phone's Sort button. Only transient actions such as Clear wrap below.
    <div
      data-slot='data-table-toolbar'
      className='flex flex-wrap items-center gap-2'
    >
      {searchNode !== undefined ? (
        <div className='flex min-w-0 flex-1 basis-40 md:max-w-sm'>
          {searchNode}
        </div>
      ) : null}
      {conditions && !hideControls ? (
        <DataTableConditionFilter conditions={conditions} compact={phone} />
      ) : null}
      {extension?.start}
      {filters === undefined || hideControls ? null : phone ? (
        <DataTableFilterSheet
          count={filterCount}
          onClear={clearFiltersOf(table, options)}
          showClear={
            (options.filtered === true &&
              options.onClearFilters !== undefined) ||
            filterCount > 0
          }
        >
          {filters}
        </DataTableFilterSheet>
      ) : (
        <DataTableInlineFilters>{filters}</DataTableInlineFilters>
      )}
      {phoneSort}
      {toolbar?.(table)}
      {extension?.end != null ? (
        <div
          data-slot='data-table-extension-actions'
          // The summary is on the pager's left here (application change), so the actions always end the row.
          className='ml-auto flex shrink-0 items-center gap-2'
        >
          {extension.end}
        </div>
      ) : null}
      {actions}
    </div>
  );
}

function feedbackActions<TData, TValue>(
  table: TableInstance<TData>,
  state: ListState,
  options: DataTableProps<TData, TValue>,
  phone: boolean,
) {
  const {
    filtered = false,
    filters,
    onClearFilters,
    onRetry,
    loading,
  } = options;
  // The host's applied search or filters keep "Clear filters" beside its controls while rows show; on a phone the
  // filter sheet has it instead.
  const inSheet =
    phone &&
    filters !== undefined &&
    (state === 'ready' || state === 'refresh-failed');
  const clearsWithResults =
    filtered && onClearFilters !== undefined && !inSheet;
  // With no matching rows or a failed first load, the message that replaces the table has the button itself.
  const hasStateActions =
    (clearsWithResults &&
      state !== 'no-results' &&
      state !== 'forbidden' &&
      state !== 'unauthenticated') ||
    (state === 'refresh-failed' && onRetry !== undefined) ||
    state === 'unauthenticated';
  return hasStateActions ? (
    <ListFeedbackActions
      state={state}
      onClear={clearFiltersOf(table, options)}
      filtered={clearsWithResults}
      onRetry={state === 'failed' ? undefined : onRetry}
      busy={loading}
    />
  ) : null;
}

function sortMenu<TData, TValue>(
  table: TableInstance<TData>,
  { getColumnLabel, views }: DataTableProps<TData, TValue>,
) {
  if (!getColumnLabel) return null;
  const label = views
    ? (column: Column<TData, unknown>) =>
        views.labelOf(column.id) ?? getColumnLabel(column)
    : getColumnLabel;
  return <DataTableSortMenu table={table} compact getColumnLabel={label} />;
}
