import { useTranslation } from '@nocobase/i18n/client';
import { AlertCircleIcon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { Outlet, useResolvedPath } from 'react-router';

import { DataTable } from '#components/data-table';
import {
  AppliedFiltersBar,
  type FilterDimension,
  FilterMenu,
} from '#components/filter-menu';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';
import {
  readTableUrlState,
  useTableUrlState,
} from '#hooks/use-table-url-state';
import { useUrlSearch } from '#hooks/use-url-search';

import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import { RefreshButton } from '../tickets/refresh-button.js';
import type { ListBody } from '../types.js';
import { TASK_SORTABLE, useTaskColumns } from './columns.js';
import { useFocusOnReturn } from '../use-focus-on-return.js';
import { useAnyTask } from './list-data.js';
import { TasksEmpty } from './list-states.js';
import { MyWorkTabs } from './my-work-tabs.js';
import { useMyTasksAllowed } from './permissions.js';
import type { TaskSummary, TasksOutletContext } from './types.js';
import { useTasksChanged } from '../live.js';
import { OVER_PAGE_OUTLET } from '../tickets/detail/layout.js';

const PAGE_SIZES = [10, 20, 50] as const;
/** Overdue first: by due time, those without one last (the confirmed §12 deviation from T1.8). */
const TABLE_OPTIONS = {
  defaultPageSize: 20,
  pageSizeOptions: PAGE_SIZES,
  sortColumns: TASK_SORTABLE,
  defaultSorting: [{ id: 'dueAt', desc: false }],
};

/**
 * Route `/my-tickets/tasks`: the tasks assigned to the signed-in person, overdue first, open ones unless All is
 * chosen (design §3.8). Their pages open over it.
 */
export default function MyTasksTab(): ReactElement {
  const { t } = useTranslation();
  const basePath = useResolvedPath('..', { relative: 'route' }).pathname;
  const { allowed, pending } = useMyTasksAllowed();
  const searchRef = useRef<HTMLInputElement>(null);
  const { active } = useListLocation();
  const { searchParams, search, inputProps, updateParams, clear } =
    useUrlSearch({
      resetParams: ['page'],
    });
  const all = searchParams.get('status') === 'all';
  const { paginationState, sortingState } = readTableUrlState(
    searchParams,
    TABLE_OPTIONS,
  );
  const sort = sortingState[0] ?? TABLE_OPTIONS.defaultSorting[0];
  const sortChosen = searchParams.has('sort');

  function changeScope(value: string | null): void {
    updateParams((params) => {
      if (value) params.set('status', 'all');
      else params.delete('status');
      params.delete('page');
    });
  }
  function clearFilters(): void {
    clear((params) => params.delete('status'));
    searchRef.current?.focus();
  }

  const remote = new URLSearchParams({
    ...(search ? { q: search } : {}),
    view: 'mine',
    ...(all ? { status: 'all' } : {}),
    page: String(paginationState.pageIndex + 1),
    pageSize: String(paginationState.pageSize),
    sort: sort?.id ?? 'dueAt',
    order: sort?.desc ? 'desc' : 'asc',
  });
  const request = useListData<ListBody<TaskSummary>>(`tasks?${remote}`, {
    active: active && allowed,
    keepPreviousData: true,
  });
  const tableState = useTableUrlState({
    ...TABLE_OPTIONS,
    active,
    revision: request.revision,
    rowCount:
      !request.loading && !request.error ? request.data?.meta.total : undefined,
  });
  const loading = request.loading && active;
  const rows = request.data?.data;
  const total = request.data?.meta.total;
  const shownQuery = new URLSearchParams(request.path.split('?')[1]);
  const rowsFiltered = Boolean(shownQuery.get('q') || shownQuery.get('status'));
  const probe = useAnyTask({
    base: 'view=mine',
    needed:
      rows !== undefined && !request.error && total === 0 && !rowsFiltered,
  });
  const error = tableState.error ?? request.error ?? probe.error;
  const { reload: reloadRows } = request;
  const { reload: reloadProbe } = probe;
  const reload = useCallback(() => {
    reloadRows();
    reloadProbe();
  }, [reloadRows, reloadProbe]);
  useTasksChanged(reload);

  const focusSearchAfterReloadRef = useRef(false);
  useEffect(() => {
    if (loading || !focusSearchAfterReloadRef.current) return;
    focusSearchAfterReloadRef.current = false;
    searchRef.current?.focus();
  }, [loading]);
  const focusAfterDelete = useCallback(() => {
    requestAnimationFrame(() => searchRef.current?.focus());
    window.setTimeout(() => {
      if (document.activeElement === document.body) searchRef.current?.focus();
    }, 400);
  }, []);
  const focusSearch = useCallback(() => searchRef.current?.focus(), []);
  useFocusOnReturn(!active, focusSearch);
  const outletContext = useMemo<TasksOutletContext>(
    () => ({ reload, focusAfterDelete }),
    [reload, focusAfterDelete],
  );

  const columns = useTaskColumns({
    columns: ['number', 'title', 'status', 'dueAt', 'tickets', 'updatedAt'],
    sortable: ['status', 'dueAt', 'updatedAt'],
  });

  let content: ReactElement;
  if (!pending && !allowed) {
    // Reached by its URL without the tab: say so where the list would be (S6).
    content = (
      <Alert variant='destructive'>
        <AlertCircleIcon />
        <AlertDescription>{t('support.error.forbidden')}</AlertDescription>
      </Alert>
    );
  } else if (error) {
    content = (
      <LoadError
        error={error}
        onRetry={() => {
          focusSearchAfterReloadRef.current = true;
          reload();
        }}
      />
    );
  } else if (
    rows === undefined ||
    (total === 0 && !rowsFiltered && probe.any === undefined)
  ) {
    content = <TableSkeleton />;
  } else if (total === 0 && !rowsFiltered && probe.any === false) {
    content = (
      <TasksEmpty
        title={t('myTickets.tasks.empty.title')}
        description={t('myTickets.tasks.empty.description')}
      />
    );
  } else if (total === 0 && !rowsFiltered) {
    content = (
      <TasksEmpty
        title={t('tasks.empty.todoTitle')}
        description={t('myTickets.tasks.todoEmpty.description')}
        action={
          <Button variant='outline' onClick={() => changeScope('all')}>
            {t('myTickets.tasks.todoEmpty.showAll')}
          </Button>
        }
      />
    );
  } else {
    content = (
      <DataTable
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        manualPagination
        rowCount={total ?? 0}
        paginationState={tableState.paginationState}
        onPaginationChange={tableState.onPaginationChange}
        manualSorting
        sortingState={tableState.sortingState}
        onSortingChange={tableState.onSortingChange}
        pageSizeOptions={PAGE_SIZES}
        showSelectedCount={false}
        loading={loading}
        // A filtered list that came back empty: the standard "no results" line, with Clear beside the list.
        listState={rowsFiltered && rows.length === 0 ? 'no-results' : undefined}
        onClearFilters={clearFilters}
      />
    );
  }

  // The filters, a menu in the header, as on the company list (the keyword in its search box at the top). Without a value the
  // list shows the open tasks; All adds the done ones.
  const filterDimensions: FilterDimension[] = [
    {
      key: 'status',
      label: t('tasks.fields.status'),
      options: [{ value: 'all', label: t('myTickets.tasks.scope.all') }],
      value: all ? 'all' : null,
      onChange: changeScope,
    },
  ];

  const filterKeyword = {
    applied: search,
    inputProps,
    onClear: () => clear(),
    placeholder: t('listToolbar.searchIn.tasks'),
  };
  return (
    <PageContainer>
      <PageHeader
        title={t('myTickets.title')}
        actions={
          <>
            {loading && rows !== undefined ? (
              <Spinner className='text-muted-foreground' />
            ) : null}
            {/* The sort is not a filter: its reset sits before the filters while a column sort is chosen. */}
            {sortChosen ? (
              <Button
                variant='outline'
                onClick={() =>
                  updateParams((params) => {
                    params.delete('sort');
                    params.delete('order');
                    params.delete('page');
                  })
                }
              >
                {t('tasks.resetSort')}
              </Button>
            ) : null}
            <FilterMenu
              dimensions={filterDimensions}
              keyword={filterKeyword}
              onClear={clearFilters}
            />
            <RefreshButton loading={loading} onRefresh={reload} />
          </>
        }
      />
      <MyWorkTabs basePath={basePath} />
      {/* The filters applied, at the top of the list. */}
      <AppliedFiltersBar
        dimensions={filterDimensions}
        keyword={filterKeyword}
      />
      {content}
      {/* Out of the flow, so a route's loading placeholder does not lengthen the list for a moment. */}
      <div className={OVER_PAGE_OUTLET}>
        <Outlet context={outletContext} />
      </div>
    </PageContainer>
  );
}
