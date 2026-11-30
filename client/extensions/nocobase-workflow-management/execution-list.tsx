import type { ListState } from '@nocobase/app-client';
import type { ReactElement, ReactNode } from 'react';
import type {
  CellContext,
  ColumnMeta,
  HeaderContext,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { Button } from '#components/ui/button';
import { DataTable } from '#components/data-table/data-table';

export interface WorkflowExecutionRow {
  id: string;
  record: ReactNode;
  /** Application change: shown only when `labels.workflow` is given. */
  workflow?: ReactNode;
  state: ReactNode;
  /** Application addition: the record's owner, shown when `labels.owner` is given. */
  owner?: ReactNode;
  createdAt: ReactNode;
}
export interface WorkflowExecutionListProps {
  rows: readonly WorkflowExecutionRow[];
  loaded: boolean;
  loading: boolean;
  filters: ReactNode;
  /** Application change: a heading on the left of the filters' row, which then sits on the right. */
  title?: ReactNode;
  status?: ReactNode;
  listState?: ListState;
  onClearFilters?: () => void;
  empty?: ReactNode;
  labels: {
    /** Legacy adapter label; ready lists no longer render a Refresh control. */
    refresh?: string;
    record: string;
    /**
     * Application change: titles the workflow column; omitted, there is none, as on a page of one workflow's
     * executions.
     */
    workflow?: string;
    state: string;
    /** Application addition: titles an owner column between the state and the date; omitted, there is none. */
    owner?: string;
    createdAt: string;
    previous: string;
    next: string;
  };
  order: 'newest' | 'oldest';
  onSort: () => void;
  /**
   * Application addition: when given, the state header sorts too and calls it. `sortedBy` names the column the
   * rows are ordered by (the date unless it says `state`); with `state`, `order` is its direction, `oldest` ascending.
   */
  onSortState?: () => void;
  sortedBy?: 'createdAt' | 'state';
  onRefresh: () => void;
  pagination: ReactNode;
  previousDisabled: boolean;
  nextDisabled: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

type ExecutionDateMeta = ColumnMeta<WorkflowExecutionRow, unknown> &
  Pick<WorkflowExecutionListProps, 'labels' | 'order' | 'onSort' | 'sortedBy'>;
type ExecutionStateMeta = ColumnMeta<WorkflowExecutionRow, unknown> &
  Pick<WorkflowExecutionListProps, 'labels' | 'order' | 'sortedBy'> & {
    onSortState: () => void;
  };

export function WorkflowExecutionList({
  rows,
  loaded,
  loading,
  filters,
  title,
  status,
  empty,
  labels,
  order,
  onSort,
  onSortState,
  sortedBy = 'createdAt',
  listState,
  onClearFilters,
  onRefresh,
  pagination,
  previousDisabled,
  nextDisabled,
  onPrevious,
  onNext,
}: WorkflowExecutionListProps): ReactElement {
  const activityMeta: ExecutionDateMeta = { labels, order, onSort, sortedBy };
  const stateMeta: ExecutionStateMeta | undefined = onSortState
    ? { labels, order, sortedBy, onSortState }
    : undefined;
  return (
    <section className='flex flex-col gap-4'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        {title}
        <div
          className={
            title
              ? 'ml-auto flex flex-wrap items-center justify-end gap-2'
              : 'flex flex-wrap items-center gap-2'
          }
        >
          {filters}
        </div>
      </div>
      {status}
      {(listState !== undefined || loaded || loading) && (
        <div className='bg-card'>
          <DataTable
            data={rows}
            listState={
              listState ??
              (!loaded ? 'loading' : rows.length ? 'ready' : 'empty')
            }
            onRetry={onRefresh}
            onClearFilters={onClearFilters}
            getRowId={(row) => row.id}
            pagination={false}
            manualSorting
            sortingState={[{ id: sortedBy, desc: order === 'newest' }]}
            loading={loading}
            // Application change: the words alone, which the list's feedback draws in place of its "No data yet".
            emptyMessage={loaded ? empty : undefined}
            columns={[
              {
                id: 'record',
                header: labels.record,
                enableSorting: false,
                cell: ExecutionRecordCell,
              },
              ...(labels.workflow
                ? [
                    {
                      id: 'workflow',
                      header: labels.workflow,
                      enableSorting: false,
                      cell: ExecutionWorkflowCell,
                    },
                  ]
                : []),
              // Application change: the state sorts when the page passes `onSortState`.
              stateMeta
                ? {
                    id: 'state',
                    accessorFn: () => null,
                    enableSorting: true,
                    meta: stateMeta,
                    header: ExecutionStateHeader,
                    cell: ExecutionStateCell,
                  }
                : {
                    id: 'state',
                    header: labels.state,
                    enableSorting: false,
                    cell: ExecutionStateCell,
                  },
              // Application addition (tasks design §3.10): who the record belongs to, as both workflows' rows carry it.
              ...(labels.owner
                ? [
                    {
                      id: 'owner',
                      header: labels.owner,
                      enableSorting: false,
                      cell: ExecutionOwnerCell,
                    },
                  ]
                : []),
              {
                id: 'createdAt',
                accessorFn: (row) => row.createdAt,
                enableSorting: true,
                meta: activityMeta,
                header: ExecutionDateHeader,
                cell: ExecutionCreatedAtCell,
              },
            ]}
          />
        </div>
      )}
      <div className='flex flex-wrap items-center justify-between gap-3 text-sm'>
        <p>{pagination}</p>
        <div className='flex gap-2'>
          <Button
            variant='outline'
            disabled={previousDisabled}
            onClick={onPrevious}
          >
            {labels.previous}
          </Button>
          <Button variant='outline' disabled={nextDisabled} onClick={onNext}>
            {labels.next}
          </Button>
        </div>
      </div>
    </section>
  );
}

function ExecutionRecordCell({
  row,
}: CellContext<WorkflowExecutionRow, unknown>) {
  return row.original.record;
}

function ExecutionWorkflowCell({
  row,
}: CellContext<WorkflowExecutionRow, unknown>) {
  return row.original.workflow;
}

function ExecutionStateCell({
  row,
}: CellContext<WorkflowExecutionRow, unknown>) {
  return row.original.state;
}

function ExecutionOwnerCell({
  row,
}: CellContext<WorkflowExecutionRow, unknown>) {
  return row.original.owner ?? null;
}

function ExecutionCreatedAtCell({
  row,
}: CellContext<WorkflowExecutionRow, unknown>) {
  return row.original.createdAt;
}

function ExecutionDateHeader({
  column,
}: HeaderContext<WorkflowExecutionRow, unknown>) {
  const { labels, order, onSort, sortedBy } = column.columnDef
    .meta as ExecutionDateMeta;
  return (
    <Button variant='ghost' size='sm' onClick={onSort}>
      {labels.createdAt}
      {/* Application change: no arrow while another column orders the rows. */}
      {sortedBy !== 'createdAt' ? null : order === 'newest' ? (
        <ArrowDown />
      ) : (
        <ArrowUp />
      )}
    </Button>
  );
}

/** Application addition: the state header, sortable like the date's. */
function ExecutionStateHeader({
  column,
}: HeaderContext<WorkflowExecutionRow, unknown>) {
  const { labels, order, onSortState, sortedBy } = column.columnDef
    .meta as ExecutionStateMeta;
  return (
    <Button variant='ghost' size='sm' onClick={onSortState}>
      {labels.state}
      {sortedBy !== 'state' ? null : order === 'newest' ? (
        <ArrowDown />
      ) : (
        <ArrowUp />
      )}
    </Button>
  );
}
