import { useTranslation } from '@nocobase/i18n/client';
import type {
  ColumnSort,
  OnChangeFn,
  PaginationState,
  SortingState,
} from '@tanstack/react-table';
import { SearchIcon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Outlet, useOutlet, useOutletContext } from 'react-router';

import { DataTable } from '#components/data-table';
import { ListToolbar } from '#components/list-toolbar';
import { useListToolbar } from '#hooks/use-list-toolbar';
import { Button } from '#components/ui/button';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#components/ui/input-group';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { LoadError } from '../../load-error.js';
import { TableSkeleton } from '../../skeletons.js';
import { useTaskColumns } from '../../tasks/columns.js';
import {
  StatusFilter,
  TasksEmpty,
  TasksNoResults,
} from '../../tasks/list-states.js';
import { useAnyTask } from '../../tasks/list-data.js';
import { useFocusOnReturn } from '../../use-focus-on-return.js';
import type { TaskSummary, TasksOutletContext } from '../../tasks/types.js';
import { RefreshButton } from '../../tickets/refresh-button.js';
import type { CompanyPageOutletContext, ListBody } from '../../types.js';

const PAGE_SIZE = 20;
const DEFAULT_SORT: ColumnSort = { id: 'updatedAt', desc: true };
const SORTABLE = ['status', 'dueAt', 'updatedAt'] as const;

/**
 * Tab `tasks` of a company's page (tasks design §3.9): the tasks linked to any of its tickets, latest update first
 * until a header sorts. Like the Tickets tab, the search, status, sort and page stay in this tab's state rather than
 * the URL, which belongs to the companies list behind (its `q`, sort and page).
 */
export default function CompanyTasksTab(): ReactElement {
  const { t } = useTranslation();
  const { company, reloadCompany, reportRows, focusTitle } =
    useOutletContext<CompanyPageOutletContext>();
  const searchRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>();
  // The filters start closed; the empty state's "Show all" opens them to focus the status filter.
  const [filtersOpen, setFiltersOpen] = useState(false);
  // The filter toggle and its panel, the search first; the toggle in the row above the list.
  const toolbar = useListToolbar({
    searchRef,
    activeCount: (search ? 1 : 0) + (status ? 1 : 0),
    open: filtersOpen,
    onOpenChange: setFiltersOpen,
  });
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
  // Typing searches about 300 ms after the last key; the box keeps its own text meanwhile (A7).
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(text.trim());
      setPagination((current) => ({ ...current, pageIndex: 0 }));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [text]);

  const base = new URLSearchParams({ view: 'all', companyId: company.id });
  const query = new URLSearchParams(base);
  if (search) query.set('q', search);
  if (status) query.set('status', status);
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
  const shownQuery = new URLSearchParams(request.path.split('?')[1]);
  const filtered = Boolean(shownQuery.get('q') || shownQuery.get('status'));
  const probe = useAnyTask({
    base: base.toString(),
    needed: rows !== undefined && !request.error && total === 0 && !filtered,
  });
  const error = request.error ?? probe.error;
  useEffect(() => {
    reportRows('tasks', error || rows === undefined ? undefined : true);
  }, [reportRows, error, rows]);
  useEffect(() => () => reportRows('tasks', undefined), [reportRows]);

  const { reload: reloadRows } = request;
  const { reload: reloadProbe } = probe;
  const reloadAll = useCallback(() => {
    reloadRows();
    reloadProbe();
    reloadCompany();
  }, [reloadRows, reloadProbe, reloadCompany]);
  const focusAfterDelete = useCallback(() => {
    const focus = (): void => {
      if (searchRef.current) searchRef.current.focus();
      else focusTitle();
    };
    requestAnimationFrame(focus);
    window.setTimeout(() => {
      if (document.activeElement === document.body) focus();
    }, 400);
  }, [focusTitle]);
  const focusSearch = useCallback(() => searchRef.current?.focus(), []);
  useFocusOnReturn(useOutlet() !== null, focusSearch);
  const outletContext = useMemo<TasksOutletContext>(
    () => ({ reload: reloadAll, focusAfterDelete }),
    [reloadAll, focusAfterDelete],
  );

  function clearFilters(): void {
    setText('');
    setSearch('');
    setStatus(undefined);
    setPagination((current) => ({ ...current, pageIndex: 0 }));
    searchRef.current?.focus();
  }

  const columns = useTaskColumns({
    columns: ['title', 'status', 'dueAt', 'owner', 'tickets', 'updatedAt'],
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
            onClick={() => {
              setStatus('all');
              // Opens the filters so focus can land on the status filter that now reads All statuses.
              setFiltersOpen(true);
              requestAnimationFrame(() =>
                document.getElementById('company-tasks-status')?.focus(),
              );
            }}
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
        emptyMessage={
          filtered ? <TasksNoResults onClear={clearFilters} /> : null
        }
      />
    );
  }

  return (
    <>
      {/* The tab has no header of its own: its Refresh ends its toolbar (guideline R4). */}
      <ListToolbar
        state={toolbar}
        search={
          <InputGroup className='w-full sm:max-w-xs'>
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              ref={searchRef}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={t('tasks.search.placeholder')}
              aria-label={t('tasks.search.label')}
            />
          </InputGroup>
        }
        filters={
          <>
            <StatusFilter
              id='company-tasks-status'
              value={status}
              onChange={(value) => {
                setStatus(value ?? undefined);
                setPagination((current) => ({ ...current, pageIndex: 0 }));
              }}
            />
            {text.trim() || status ? (
              <Button variant='ghost' onClick={clearFilters}>
                {t('support.filters.clear')}
              </Button>
            ) : null}
          </>
        }
        embedded={{
          actions:
            loading && rows !== undefined ? (
              <Spinner className='text-muted-foreground' />
            ) : null,
          trailing: <RefreshButton loading={loading} onRefresh={reloadAll} />,
        }}
      />
      {content}
      {/* A task's page opens over this tab (I9). */}
      <Outlet context={outletContext} />
    </>
  );
}
