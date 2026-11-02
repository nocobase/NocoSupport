import { useTranslation } from '@nocobase/i18n/client';
import { AlertCircleIcon, SearchIcon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Outlet, useResolvedPath } from 'react-router';

import { DataTable } from '#components/data-table';
import { ListToolbar } from '#components/list-toolbar';
import { useListToolbar } from '#hooks/use-list-toolbar';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#components/ui/input-group';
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
import { FilterSelect } from '../tickets/filter-select.js';
import { RefreshButton } from '../tickets/refresh-button.js';
import type { ListBody } from '../types.js';
import { TASK_SORTABLE, useTaskColumns } from './columns.js';
import { useFocusOnReturn } from '../use-focus-on-return.js';
import { useAnyTask } from './list-data.js';
import { TasksEmpty, TasksNoResults } from './list-states.js';
import { MyWorkTabs } from './my-work-tabs.js';
import { useMyTasksAllowed } from './permissions.js';
import type { TaskSummary, TasksOutletContext } from './types.js';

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
  const { searchParams, search, text, inputProps, updateParams, clear } =
    useUrlSearch({ resetParams: ['page'] });
  const all = searchParams.get('status') === 'all';
  const { paginationState, sortingState } = readTableUrlState(
    searchParams,
    TABLE_OPTIONS,
  );
  const sort = sortingState[0] ?? TABLE_OPTIONS.defaultSorting[0];
  const sortChosen = searchParams.has('sort');

  // The filters start closed; the empty state's "Show all" opens them to focus the scope filter.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const hasFilters = text.trim() !== '' || all;
  // The filter toggle: in the header before the create button; the panel, with the search first, under it.
  const toolbar = useListToolbar({
    searchRef,
    activeCount: (search ? 1 : 0) + (all ? 1 : 0),
    open: filtersOpen,
    onOpenChange: setFiltersOpen,
  });
  function clearFilters(): void {
    clear((params) => params.delete('status'));
    searchRef.current?.focus();
  }

  const remote = new URLSearchParams({
    view: 'mine',
    ...(search ? { q: search } : {}),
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
  const rowsFiltered = ['q', 'status'].some((name) => shownQuery.get(name));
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
    columns: ['title', 'status', 'dueAt', 'tickets', 'updatedAt'],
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
          <Button
            variant='outline'
            onClick={() => {
              updateParams((params) => {
                params.set('status', 'all');
                params.delete('page');
              });
              // Opens the filters so focus can land on the scope filter that now reads All.
              setFiltersOpen(true);
              requestAnimationFrame(() =>
                document.getElementById('my-tasks-scope')?.focus(),
              );
            }}
          >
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
        emptyMessage={
          rowsFiltered ? <TasksNoResults onClear={clearFilters} /> : null
        }
      />
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('myTickets.title')}
        actions={
          <>
            {loading && rows !== undefined ? (
              <Spinner className='text-muted-foreground' />
            ) : null}
            {toolbar.toggle}
            <RefreshButton loading={loading} onRefresh={reload} />
          </>
        }
      />
      <MyWorkTabs basePath={basePath} />
      <ListToolbar
        state={toolbar}
        search={
          <InputGroup className='w-full sm:max-w-xs'>
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              ref={searchRef}
              {...inputProps}
              placeholder={t('tasks.search.placeholder')}
              aria-label={t('tasks.search.label')}
            />
          </InputGroup>
        }
        persistent={
          // The sort is not a filter: its reset stays visible while the filters are closed.
          sortChosen ? (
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
          ) : null
        }
        filters={
          <>
            <FilterSelect
              id='my-tasks-scope'
              value={all ? 'everything' : undefined}
              allLabel={t('myTickets.tasks.scope.open')}
              groups={[
                {
                  options: [
                    {
                      value: 'everything',
                      label: t('myTickets.tasks.scope.all'),
                    },
                  ],
                },
              ]}
              onChange={(value) =>
                updateParams((params) => {
                  if (value) params.set('status', 'all');
                  else params.delete('status');
                  params.delete('page');
                })
              }
              aria-label={t('myTickets.tasks.scope.label')}
            />
            {hasFilters ? (
              <Button variant='ghost' onClick={clearFilters}>
                {t('support.filters.clear')}
              </Button>
            ) : null}
          </>
        }
      />
      {content}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}
