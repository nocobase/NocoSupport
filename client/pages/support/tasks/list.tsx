import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnSort } from '@tanstack/react-table';
import { PlusIcon, SearchIcon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  useLocation,
  useParams,
  useResolvedPath,
} from 'react-router';

import { DataTable } from '#components/data-table';
import { ListToolbar } from '#components/list-toolbar';
import { useListToolbar } from '#hooks/use-list-toolbar';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button, buttonVariants } from '#components/ui/button';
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
import { cn } from 'cn';

import { LoadError } from '../load-error.js';
import { RemotePicker } from '../remote-picker.js';
import { TableSkeleton } from '../skeletons.js';
import { FilterSelect } from '../tickets/filter-select.js';
import { RefreshButton } from '../tickets/refresh-button.js';
import { isOneOfValues } from '../tickets/types.js';
import type { ListBody, Named } from '../types.js';
import { TASK_SORTABLE, useTaskColumns } from './columns.js';
import { StatusFilter, TasksEmpty, TasksNoResults } from './list-states.js';
import { useFocusOnReturn } from '../use-focus-on-return.js';
import { useAnyTask } from './list-data.js';
import {
  TASK_STATES,
  TASK_VIEWS,
  type TaskSummary,
  type TasksOutletContext,
  type TaskView,
} from './types.js';

const PAGE_SIZES = [10, 20, 50] as const;
/** Each view's default order (design §3.2): Mine by due time (the confirmed §12 deviation), All by update. */
const DEFAULT_SORT: Record<TaskView, ColumnSort> = {
  mine: { id: 'dueAt', desc: false },
  all: { id: 'updatedAt', desc: true },
};
const tableOptions = (view: TaskView) => ({
  defaultPageSize: 20,
  pageSizeOptions: PAGE_SIZES,
  sortColumns: TASK_SORTABLE,
  defaultSorting: [DEFAULT_SORT[view]],
});
/** The list's own filters: what Clear filters removes and what makes a result "filtered". */
const FILTERS = ['q', 'status', 'due', 'ownerId'] as const;

/**
 * Route `/tasks/:view`: Mine or All as a tab, with search, filters and server paging (design §3.2). The task
 * page and the create dialog open over it through its Outlet.
 */
export default function TaskListPage(): ReactElement {
  const { view: viewParam = '' } = useParams();
  const { active } = useListLocation();
  const location = useLocation();
  if (!isOneOfValues(TASK_VIEWS, viewParam)) {
    if (active)
      return (
        <Navigate
          replace
          relative='path'
          to={{ pathname: '../mine', search: location.search }}
        />
      );
    return <TaskList view='mine' />;
  }
  return <TaskList key={viewParam} view={viewParam} />;
}

function TaskList({ view }: { readonly view: TaskView }): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const searchRef = useRef<HTMLInputElement>(null);
  const listsPath = useResolvedPath('..', { relative: 'path' }).pathname;
  const { active } = useListLocation();
  const viewAll = useCan({
    resource: { type: 'composite', id: 'support.tasks' },
    action: 'view',
  });
  const createPermission = useCan({
    resource: { type: 'composite', id: 'support.tasks' },
    action: 'create',
  });
  const canCreate = createPermission.can;
  const options = tableOptions(view);

  const { searchParams, search, text, inputProps, updateParams, clear } =
    useUrlSearch({ resetParams: ['page'] });
  const read = (name: string) => searchParams.get(name) || undefined;
  const statusParam = read('status');
  const status =
    statusParam === 'all' || isOneOfValues(TASK_STATES, statusParam)
      ? statusParam
      : undefined;
  const overdue = read('due') === 'overdue';
  const ownerId = view === 'all' ? read('ownerId') : undefined;
  const { paginationState, sortingState } = readTableUrlState(
    searchParams,
    options,
  );
  const sort = sortingState[0] ?? DEFAULT_SORT[view];
  const sortChosen = searchParams.has('sort');

  function changeParams(values: Record<string, string | null>): void {
    updateParams((params) => {
      for (const [name, value] of Object.entries(values)) {
        if (value) params.set(name, value);
        else params.delete(name);
      }
      params.delete('page');
    });
  }

  const [pickedOwner, setPickedOwner] = useState<Named | null>(null);
  // The filters start closed; the empty state's "Show all" opens them to focus the status filter.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const hasFilters =
    text.trim() !== '' || Boolean(status || overdue || ownerId);
  // The filter toggle: in the header before the create button; the panel, with the search first, under it.
  const toolbar = useListToolbar({
    searchRef,
    activeCount: [search, status, overdue, ownerId].filter(Boolean).length,
    open: filtersOpen,
    onOpenChange: setFiltersOpen,
  });
  function clearFilters(): void {
    clear((params) => {
      for (const name of FILTERS) params.delete(name);
    });
    setPickedOwner(null);
    searchRef.current?.focus();
  }

  const remote = new URLSearchParams({
    view,
    ...(search ? { q: search } : {}),
    ...(status ? { status } : {}),
    ...(overdue ? { overdue: 'true' } : {}),
    ...(ownerId ? { ownerId } : {}),
    page: String(paginationState.pageIndex + 1),
    pageSize: String(paginationState.pageSize),
    // Always sent: the server's own default is due time, which All does not use.
    sort: sort.id,
    order: sort.desc ? 'desc' : 'asc',
  });
  const request = useListData<ListBody<TaskSummary>>(`tasks?${remote}`, {
    active,
    keepPreviousData: true,
  });
  const tableState = useTableUrlState({
    ...options,
    active,
    revision: request.revision,
    rowCount:
      !request.loading && !request.error ? request.data?.meta.total : undefined,
  });
  const loading = request.loading && active;
  const rows = request.data?.data;
  const total = request.data?.meta.total;
  const shownQuery = new URLSearchParams(request.path.split('?')[1]);
  const rowsFiltered = ['q', 'status', 'overdue', 'ownerId'].some((name) =>
    shownQuery.get(name),
  );
  const probe = useAnyTask({
    base: `view=${view}`,
    needed:
      rows !== undefined &&
      !request.error &&
      total === 0 &&
      !rowsFiltered &&
      shownQuery.get('view') === view,
  });
  const error = tableState.error ?? request.error ?? probe.error;
  const { reload: reloadRows } = request;
  const { reload: reloadProbe } = probe;
  const reload = useCallback(() => {
    reloadRows();
    reloadProbe();
  }, [reloadRows, reloadProbe]);

  // A filter restored from the URL is named from the people list, never left blank (guideline T1.2).
  const people = useListData<{ data: Named[] }>('supportAssignees?limit=500', {
    active: Boolean(ownerId && pickedOwner?.id !== ownerId),
  });
  const selectedOwner: Named | null = ownerId
    ? {
        id: ownerId,
        name:
          [
            pickedOwner,
            people.data?.data.find((person) => person.id === ownerId),
            rows?.find((row) => row.ownerId === ownerId)?.owner,
          ].find((item) => item?.id === ownerId && item.name)?.name ??
          t('tickets.filters.unknown'),
      }
    : null;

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

  // A tab switch keeps the search, status and due filters; the owner, the sort and the page belong to the view.
  const tabTarget = (tab: TaskView) => {
    const params = new URLSearchParams(location.search);
    for (const name of ['page', 'sort', 'order', 'ownerId'])
      params.delete(name);
    return { pathname: `${listsPath}/${tab}`, search: params.toString() };
  };
  const tabs = TASK_VIEWS.filter((tab) => tab !== 'all' || viewAll.can);

  const createButton = (
    <Button
      render={<Link to={{ pathname: 'new', search: location.search }} />}
      nativeButton={false}
    >
      <PlusIcon data-icon='inline-start' />
      {t('tasks.new')}
    </Button>
  );

  // Design §3.2.1: only All with no task in any status is the empty list whose action lives in the empty state.
  const emptyAll = view === 'all' && probe.any === false;
  const deciding =
    rows === undefined ||
    (probe.any === undefined && total === 0 && !rowsFiltered);

  const columns = useTaskColumns({
    columns:
      view === 'all'
        ? [
            'title',
            'status',
            'dueAt',
            'owner',
            'tickets',
            'updatedAt',
            'createdAt',
          ]
        : ['title', 'status', 'dueAt', 'tickets', 'updatedAt', 'createdAt'],
    sortable: TASK_SORTABLE,
  });

  let content: ReactElement;
  if (error) {
    content = (
      <LoadError
        error={error}
        onRetry={() => {
          focusSearchAfterReloadRef.current = true;
          reload();
        }}
      />
    );
  } else if (deciding) {
    content = <TableSkeleton />;
  } else if (total === 0 && !rowsFiltered && probe.any === false) {
    content =
      view === 'all' ? (
        <TasksEmpty
          title={t('tasks.empty.title')}
          description={
            canCreate
              ? t('tasks.empty.description')
              : t('support.noCreatePermission')
          }
          action={canCreate ? createButton : undefined}
        />
      ) : (
        <TasksEmpty
          title={t('tasks.empty.mineTitle')}
          description={t('tasks.empty.mineDescription')}
        />
      );
  } else if (total === 0 && !rowsFiltered) {
    content = (
      <TasksEmpty
        title={t('tasks.empty.todoTitle')}
        description={t('tasks.empty.todoDescription')}
        action={
          <Button
            variant='outline'
            onClick={() => {
              changeParams({ status: 'all' });
              // Opens the filters so focus can land on the status filter that now reads All statuses.
              setFiltersOpen(true);
              requestAnimationFrame(() =>
                document.getElementById('tasks-filter-status')?.focus(),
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
        data={rows ?? []}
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
        title={t('tasks.title')}
        actions={
          <>
            {loading && rows !== undefined ? (
              <Spinner className='text-muted-foreground' />
            ) : null}
            {toolbar.toggle}
            {/* Decided from loaded data: none while deciding, none while the empty state carries it (L7). */}
            {canCreate && !deciding && !error && !emptyAll
              ? createButton
              : null}
            <RefreshButton loading={loading} onRefresh={reload} />
          </>
        }
      />
      {tabs.length > 1 ? (
        <nav
          aria-label={t('tasks.views.label')}
          className='flex flex-wrap gap-1 border-b pb-2'
        >
          {tabs.map((tab) => (
            <NavLink
              key={tab}
              className={cn(
                buttonVariants({ variant: 'ghost', size: 'sm' }),
                'text-muted-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground',
              )}
              to={tabTarget(tab)}
            >
              {t(`tasks.views.${tab}`)}
            </NavLink>
          ))}
        </nav>
      ) : null}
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
          view === 'mine' && sortChosen ? (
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
            <StatusFilter
              value={status}
              onChange={(value) => changeParams({ status: value })}
            />
            <FilterSelect
              value={overdue ? 'overdue' : undefined}
              allLabel={t('tasks.due.any')}
              groups={[
                {
                  options: [
                    { value: 'overdue', label: t('tasks.due.overdue') },
                  ],
                },
              ]}
              onChange={(value) => changeParams({ due: value })}
              aria-label={t('tasks.due.label')}
            />
            {view === 'all' ? (
              <div className='w-full sm:w-40'>
                <RemotePicker
                  path='supportAssignees'
                  value={selectedOwner}
                  onChange={(owner) => {
                    setPickedOwner(owner);
                    changeParams({ ownerId: owner?.id ?? null });
                  }}
                  placeholder={t('tasks.owner.all')}
                  aria-label={t('tasks.owner.label')}
                />
              </div>
            ) : null}
            {hasFilters ? (
              <Button variant='ghost' onClick={clearFilters}>
                {t('support.filters.clear')}
              </Button>
            ) : null}
          </>
        }
      />
      {content}
      {/* The create dialog and the task page render here and refresh the list through its context. */}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}
