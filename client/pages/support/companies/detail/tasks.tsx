import { useTranslation } from '@nocobase/i18n/client';
import type {
  ColumnSort,
  OnChangeFn,
  PaginationState,
  SortingState,
} from '@tanstack/react-table';
import {
  type ChangeEvent,
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Outlet, useOutlet, useOutletContext } from 'react-router';

import { DataTable } from '#components/data-table';
import {
  AppliedFiltersBar,
  type FilterDimension,
  FilterMenu,
} from '#components/filter-menu';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { LoadError } from '../../load-error.js';
import { TableSkeleton } from '../../skeletons.js';
import { useTaskColumns } from '../../tasks/columns.js';
import { TasksEmpty } from '../../tasks/list-states.js';
import { TaskMark } from '../../tasks/task-mark.js';
import { useAnyTask } from '../../tasks/list-data.js';
import { useFocusOnReturn } from '../../use-focus-on-return.js';
import type { TaskSummary, TasksOutletContext } from '../../tasks/types.js';
import { RefreshButton } from '../../tickets/refresh-button.js';
import type { ListBody, RecordTabsContext } from '../../types.js';
import { useTasksChanged } from '../../live.js';

const PAGE_SIZE = 20;
const DEFAULT_SORT: ColumnSort = { id: 'updatedAt', desc: true };
const SORTABLE = ['status', 'dueAt', 'updatedAt'] as const;

/**
 * Tab `tasks` of a company's page (tasks design §3.9): the tasks linked to any of its tickets, latest update first
 * until a header sorts. Like the Tickets tab, the status filter, sort and page stay in this tab's state rather than
 * the URL, which belongs to the companies list behind (its filters, sort and page).
 */
export default function CompanyTasksTab(): ReactElement {
  const { t } = useTranslation();
  // A company's page, or a contact's: then the tasks linked to the contact's tickets.
  const { company, contact, reloadCompany, focusTitle } =
    useOutletContext<RecordTabsContext>();
  // No value is To do, the default; All statuses is `all`.
  const [status, setStatus] = useState<string>();
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: PAGE_SIZE,
  });
  const [sorting, setSorting] = useState<SortingState>([DEFAULT_SORT]);
  const onSortingChange: OnChangeFn<SortingState> = (next) => {
    setSorting((current) =>
      typeof next === 'function' ? next(current) : next,
    );
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  };
  const sort = sorting[0] ?? DEFAULT_SORT;
  function changeStatus(value: string | null): void {
    setStatus(value ?? undefined);
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  }
  // Words of a task's title or its number, typed in the Filters menu's box: kept here, as the status is, and asked of
  // the server a moment after typing stops.
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(typed.trim());
      setPagination((current) => ({ ...current, pageIndex: 0 }));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [typed]);

  const base = new URLSearchParams(
    contact
      ? { view: 'all', contactId: contact.id }
      : { view: 'all', companyId: company.id },
  );
  const query = new URLSearchParams(base);
  if (status) query.set('status', status);
  if (search) query.set('q', search);
  query.set('page', String(pagination.pageIndex + 1));
  query.set('pageSize', String(PAGE_SIZE));
  query.set('sort', sort.id);
  query.set('order', sort.desc ? 'desc' : 'asc');
  const request = useListData<ListBody<TaskSummary>>(`tasks?${query}`, {
    keepPreviousData: true,
  });
  const { loading } = request;
  const rows = request.data?.data;
  const total = request.data?.meta.total;
  // A page past the end, after the last row of the last page left the result: back to the new last page. `DataTable`
  // treats an empty page of a non-empty result as still loading, and hides the pager with it.
  if (
    !request.loading &&
    !request.error &&
    rows?.length === 0 &&
    total &&
    pagination.pageIndex > 0
  )
    setPagination({
      ...pagination,
      pageIndex: Math.max(0, Math.ceil(total / PAGE_SIZE) - 1),
    });
  const shownQuery = new URLSearchParams(request.path.split('?')[1]);
  const filtered = Boolean(shownQuery.get('status') || shownQuery.get('q'));
  const probe = useAnyTask({
    base: base.toString(),
    needed: rows !== undefined && !request.error && total === 0 && !filtered,
  });
  const error = request.error ?? probe.error;

  const { reload: reloadRows } = request;
  const { reload: reloadProbe } = probe;
  const reloadAll = useCallback(() => {
    reloadRows();
    reloadProbe();
    reloadCompany();
  }, [reloadRows, reloadProbe, reloadCompany]);
  // A task changing elsewhere, or on GitHub, reads the rows again; the record's counts keep their own refresh.
  useTasksChanged(
    useCallback(() => {
      reloadRows();
      reloadProbe();
    }, [reloadRows, reloadProbe]),
  );
  const focusAfterDelete = useCallback(() => {
    requestAnimationFrame(focusTitle);
    window.setTimeout(() => {
      if (document.activeElement === document.body) focusTitle();
    }, 400);
  }, [focusTitle]);
  useFocusOnReturn(useOutlet() !== null, focusTitle);
  const outletContext = useMemo<TasksOutletContext>(
    () => ({ reload: reloadAll, focusAfterDelete }),
    [reloadAll, focusAfterDelete],
  );

  function clearFilters(): void {
    changeStatus(null);
    setTyped('');
  }
  const filterKeyword = {
    applied: search,
    inputProps: {
      value: typed,
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        setTyped(event.target.value),
    },
    onClear: () => setTyped(''),
    placeholder: t('listToolbar.searchIn.tasks'),
  };

  // The tab's filters as the lists' Filters menu, with its search box: the status, To do when none is picked.
  const filterDimensions: FilterDimension[] = [
    {
      key: 'status',
      label: t('tasks.fields.status'),
      options: [
        {
          value: 'done',
          label: t('tasks.status.done'),
          icon: <TaskMark done className='size-3.5' />,
        },
        { value: 'all', label: t('tasks.status.all') },
      ],
      value: status ?? null,
      onChange: changeStatus,
    },
  ];

  const columns = useTaskColumns({
    columns: [
      'number',
      'title',
      'status',
      'dueAt',
      'owner',
      'tickets',
      'updatedAt',
    ],
    sortable: SORTABLE,
  });

  let content: ReactElement;
  if (error) {
    content = <LoadError error={error} onRetry={reloadAll} />;
  } else if (
    rows === undefined ||
    (total === 0 && !filtered && probe.any === undefined)
  ) {
    content = <TableSkeleton />;
  } else if (total === 0 && !filtered && probe.any === false) {
    content = (
      <TasksEmpty
        title={t('companies.tasks.emptyTitle')}
        description={t('companies.tasks.emptyDescription')}
      />
    );
  } else if (total === 0 && !filtered) {
    content = (
      <TasksEmpty
        title={t('tasks.empty.todoTitle')}
        description={t('tasks.empty.todoDescription')}
        action={
          <Button
            variant='outline'
            // The Filters menu then shows Status as All statuses.
            onClick={() => changeStatus('all')}
          >
            {t('tasks.empty.showAll')}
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
        paginationState={pagination}
        manualSorting
        sortingState={sorting}
        onSortingChange={onSortingChange}
        onPaginationChange={(next) =>
          setPagination((current) =>
            typeof next === 'function' ? next(current) : next,
          )
        }
        pageSizeOptions={[PAGE_SIZE]}
        showSelectedCount={false}
        loading={loading}
        // A filtered list that came back empty: the standard "no results" line, with Clear beside the list.
        listState={filtered && rows.length === 0 ? 'no-results' : undefined}
        onClearFilters={clearFilters}
      />
    );
  }

  return (
    <>
      {/* The tab has no header of its own: its row has the Filters menu on the left and Refresh last (guideline R4). */}
      <div className='flex items-center gap-2'>
        <div className='flex min-w-0 flex-1 flex-wrap items-center gap-2'>
          <FilterMenu
            dimensions={filterDimensions}
            keyword={filterKeyword}
            onClear={clearFilters}
          />
        </div>
        <div className='flex shrink-0 items-center gap-2'>
          {loading && rows !== undefined ? (
            <Spinner className='text-muted-foreground' />
          ) : null}
          <RefreshButton loading={loading} onRefresh={reloadAll} />
        </div>
      </div>
      {/* The filters applied, at the top of the list. */}
      <AppliedFiltersBar
        dimensions={filterDimensions}
        keyword={filterKeyword}
      />
      {content}
      {/* A task's page opens over this tab (I9). */}
      <Outlet context={outletContext} />
    </>
  );
}
