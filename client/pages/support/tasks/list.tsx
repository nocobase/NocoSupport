import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type ColumnSort,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  ArrowDownUpIcon,
  ChevronDownIcon,
  CircleUserRoundIcon,
  ClockAlertIcon,
  PlusIcon,
} from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  Link,
  Navigate,
  Outlet,
  useLocation,
  useParams,
  useResolvedPath,
} from 'react-router';

import { DataTablePagination } from '#components/data-table';
import {
  AppliedFilters,
  type FilterDimension,
  FilterMenu,
} from '#components/filter-menu';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Spinner } from '#components/ui/spinner';
import { TAB_ROW_NAV, tabLinkClassName } from '#components/tab-link';
import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';
import {
  readTableUrlState,
  useTableUrlState,
} from '#hooks/use-table-url-state';
import { useUrlSearch } from '#hooks/use-url-search';
import { cn } from 'cn';

import { ROW_STACK } from '../list-row-styles.js';
import { InitialAvatar } from '../initial-avatar.js';
import { LoadError } from '../load-error.js';
import { useNow } from '../tickets/columns.js';
import { isOneOfValues } from '../tickets/types.js';
import type { ListBody, Named } from '../types.js';
import { TASK_SORTABLE } from './columns.js';
import { DeleteTaskDialog } from './delete-task.js';
import { TaskRow, TaskRowsSkeleton } from './list-rows.js';
import { TasksEmpty } from './list-states.js';
import { useFocusOnReturn } from '../use-focus-on-return.js';
import { useTasksChanged } from '../live.js';
import { useAnyTask } from './list-data.js';
import { platformCopyKey, TASK_PLATFORMS } from './platform-copy.js';
import { QuickCreateTask } from './quick-create-opener.js';
import { PlatformMark } from './task-source.js';
import { TaskMark } from './task-mark.js';
import { useToggleTask } from './use-toggle-task.js';
import {
  TASK_VIEWS,
  type TaskSummary,
  type TasksOutletContext,
  type TaskView,
} from './types.js';
import { OVER_PAGE_OUTLET } from '../tickets/detail/layout.js';

const PAGE_SIZES = [10, 20, 50] as const;
/** Each view's default order (design §3.2): Mine by due time (the confirmed §12 deviation), All by update. */
const DEFAULT_SORT: Record<TaskView, ColumnSort> = {
  mine: { id: 'dueAt', desc: false },
  all: { id: 'updatedAt', desc: true },
};
/** What is done is browsed by what moved last, whichever view it is in. */
const DONE_SORT: ColumnSort = { id: 'updatedAt', desc: true };
const tableOptions = (defaultSort: ColumnSort) => ({
  defaultPageSize: 20,
  pageSizeOptions: PAGE_SIZES,
  sortColumns: TASK_SORTABLE,
  defaultSorting: [defaultSort],
});
/** The orders the menu offers, as `<column>:<direction>`. */
const TASK_SORTS = ['dueAt:asc', 'updatedAt:desc', 'createdAt:desc'] as const;
const sortKey = (sort: ColumnSort): string =>
  `${sort.id}:${sort.desc ? 'desc' : 'asc'}`;
/** The tabs: Mine is the viewer's own, Not done and Done everyone's that are in that state. */
type TaskTab = 'mine' | 'all' | 'done';
/** The list's own filters: what Clear filters removes and what makes a result "filtered". The status is the tabs'. */
const FILTERS = ['due', 'ownerId', 'platform'] as const;
/** What the integration filter offers: a task of our own, or one following an issue on a platform. */
const PLATFORM_FILTERS = ['internal', ...TASK_PLATFORMS] as const;
/** What the due filter offers: past due, due within a week, or with no due time at all. */
const DUE_FILTERS = ['overdue', 'week', 'none'] as const;

/**
 * Route `/tasks/:view`: tabs saying how many are in each, with a Filters menu, a menu of orders and server paging
 * (design §3.2), the tasks one ruled line each. The task page and the create dialog open over it through its Outlet.
 */
export default function TaskListPage(): ReactElement {
  const { view: viewParam = '' } = useParams();
  const { active } = useListLocation();
  const location = useLocation();
  // Read here, above the list a tab remounts, so a tab's count stays put while another tab loads.
  const counts = useTaskTabCounts(active);
  if (!isOneOfValues(TASK_VIEWS, viewParam)) {
    if (active)
      return (
        <Navigate
          replace
          relative='path'
          to={{ pathname: '../mine', search: location.search }}
        />
      );
    return <TaskList view='mine' counts={counts} />;
  }
  return <TaskList key={viewParam} view={viewParam} counts={counts} />;
}

interface TaskTabCounts {
  readonly viewAll: boolean;
  readonly mine: number | undefined;
  readonly todo: number | undefined;
  readonly done: number | undefined;
  readonly reload: () => void;
}

/** How many there are in each tab, for the tabs to say. Who cannot view them all has their own. */
function useTaskTabCounts(active: boolean): TaskTabCounts {
  const viewAll = useCan({
    resource: { type: 'resource', id: 'support.tasks' },
    action: 'view',
  });
  const mineCount = useListData<ListBody<TaskSummary>>(
    'tasks?view=mine&page=1&pageSize=1',
    { active, keepPreviousData: true },
  );
  const todoCount = useListData<ListBody<TaskSummary>>(
    'tasks?view=all&page=1&pageSize=1',
    { active: active && viewAll.can, keepPreviousData: true },
  );
  const doneCount = useListData<ListBody<TaskSummary>>(
    `tasks?view=${viewAll.can ? 'all' : 'mine'}&status=done&page=1&pageSize=1`,
    { active, keepPreviousData: true },
  );
  const { reload: reloadMine } = mineCount;
  const { reload: reloadTodo } = todoCount;
  const { reload: reloadDone } = doneCount;
  const reload = useCallback(() => {
    reloadMine();
    reloadTodo();
    reloadDone();
  }, [reloadMine, reloadTodo, reloadDone]);
  return {
    viewAll: viewAll.can,
    mine: mineCount.data?.meta.total,
    todo: todoCount.data?.meta.total,
    done: doneCount.data?.meta.total,
    reload,
  };
}

function useTaskQuery(view: TaskView) {
  const { searchParams, search, inputProps, updateParams, clear } =
    useUrlSearch({
      resetParams: ['page'],
    });
  const read = (name: string) => searchParams.get(name) || undefined;
  // To do unless the Done tab is chosen: the tabs are the status, so the filters leave it alone.
  const onlyDone = read('status') === 'done';
  const status = onlyDone ? 'done' : undefined;
  const dueParam = read('due');
  // Whether a task is past due or due soon is a question about what is still to do; done ones are not asked it.
  const due =
    !onlyDone && isOneOfValues(DUE_FILTERS, dueParam) ? dueParam : undefined;
  const defaultSort = onlyDone ? DONE_SORT : DEFAULT_SORT[view];
  const options = tableOptions(defaultSort);
  const ownerId = view === 'all' ? read('ownerId') : undefined;
  const platformParam = read('platform');
  const platform = isOneOfValues(PLATFORM_FILTERS, platformParam)
    ? platformParam
    : undefined;
  const { paginationState, sortingState } = readTableUrlState(
    searchParams,
    options,
  );
  const sort = sortingState[0] ?? defaultSort;

  function changeParams(values: Record<string, string | null>): void {
    updateParams((params) => {
      for (const [name, value] of Object.entries(values)) {
        if (value) params.set(name, value);
        else params.delete(name);
      }
      params.delete('page');
    });
  }

  function clearFilters(): void {
    clear((params) => {
      for (const name of FILTERS) params.delete(name);
    });
  }

  const remote = new URLSearchParams({
    ...(search ? { q: search } : {}),
    view,
    ...(status ? { status } : {}),
    ...(due ? { due } : {}),
    ...(ownerId ? { ownerId } : {}),
    ...(platform ? { platform } : {}),
    page: String(paginationState.pageIndex + 1),
    pageSize: String(paginationState.pageSize),
    // Always sent: the server's own default is due time, which All does not use.
    sort: sort.id,
    order: sort.desc ? 'desc' : 'asc',
  });

  return {
    remote,
    options,
    onlyDone,
    ownerId,
    due,
    platform,
    sort,
    changeParams,
    clearFilters,
    search,
    inputProps,
    clear,
  };
}
function useTaskRows(
  view: TaskView,
  active: boolean,
  { remote, options }: ReturnType<typeof useTaskQuery>,
) {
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
  const rowsFiltered = ['q', 'due', 'ownerId', 'platform'].some((name) =>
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

  return {
    request,
    tableState,
    loading,
    rows,
    total,
    rowsFiltered,
    probe,
    error,
  };
}
function useOwnerFilter(
  view: TaskView,
  ownerId: string | undefined,
  rows: readonly TaskSummary[] | undefined,
) {
  const { t } = useTranslation();
  // The people the owner filter offers (All only): the first ones by name, narrowed on the server by the menu's
  // search box a moment after typing stops.
  const [ownerQuery, setOwnerQuery] = useState('');
  const [ownerSearch, setOwnerSearch] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(
      () => setOwnerSearch(ownerQuery.trim()),
      250,
    );
    return () => window.clearTimeout(timer);
  }, [ownerQuery]);
  const owners = useListData<{ data: Named[] }>(
    ownerSearch
      ? `supportAssignees?${new URLSearchParams({ q: ownerSearch })}`
      : 'supportAssignees',
    { active: view === 'all', keepPreviousData: true },
  );

  // An owner restored from the URL beyond the offered people is named from the people list or the rows, never left
  // blank (guideline T1.2).
  const ownerOffered = owners.data?.data.some(
    (person) => person.id === ownerId,
  );
  const ownerInRows = rows?.find((row) => row.ownerId === ownerId)?.owner;
  const people = useListData<{ data: Named[] }>('supportAssignees?limit=500', {
    active: Boolean(ownerId && !ownerOffered && !ownerInRows),
  });
  const ownerName = ownerId
    ? ([
        ownerInRows,
        people.data?.data.find((person) => person.id === ownerId),
      ].find((item) => item?.id === ownerId && item.name)?.name ??
      t('tickets.filters.unknown'))
    : undefined;

  return { ownerQuery, setOwnerQuery, owners, ownerName };
}
function TaskList({
  view,
  counts,
}: {
  readonly view: TaskView;
  readonly counts: TaskTabCounts;
}): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const listsPath = useResolvedPath('..', { relative: 'path' }).pathname;
  const { active } = useListLocation();
  const canViewAll = counts.viewAll;
  const createPermission = useCan({
    resource: { type: 'resource', id: 'support.tasks' },
    action: 'create',
  });
  const canCreate = createPermission.can;

  const query = useTaskQuery(view);
  const {
    onlyDone,
    ownerId,
    due,
    platform,
    sort,
    changeParams,
    clearFilters,
    search,
    inputProps,
    clear,
  } = query;
  const {
    request,
    tableState,
    loading,
    rows,
    total,
    rowsFiltered,
    probe,
    error,
  } = useTaskRows(view, active, query);
  const { ownerQuery, setOwnerQuery, owners, ownerName } = useOwnerFilter(
    view,
    ownerId,
    rows,
  );
  const { reload: reloadRows } = request;
  const { reload: reloadProbe } = probe;
  const { reload: reloadCounts } = counts;
  const reload = useCallback(() => {
    reloadRows();
    reloadProbe();
    reloadCounts();
  }, [reloadRows, reloadProbe, reloadCounts]);
  const handle = useCan({
    resource: { type: 'resource', id: 'support.tasks' },
    action: 'handle',
  });
  const deletePermission = useCan({
    resource: { type: 'resource', id: 'support.tasks' },
    action: 'delete',
  });
  // The task whose Delete was chosen on its row, asked about before it goes.
  const [deleting, setDeleting] = useState<TaskSummary | null>(null);
  const { toggling, toggle } = useToggleTask({ settled: reload });
  // Tasks change on their own too, as GitHub closes an issue one follows: the list, its probe and the counts read again.
  useTasksChanged(reload);

  // Without a search box, a task page closing hands focus back to its row only (useFocusOnReturn).
  const focusNothing = useCallback(() => undefined, []);
  useFocusOnReturn(!active, focusNothing);
  const outletContext = useMemo<TasksOutletContext>(
    () => ({ reload }),
    [reload],
  );

  // A tab keeps the due filter; the status, the owner, the sort and the page belong to the tab left.
  const tabTarget = (tab: TaskTab) => {
    const params = new URLSearchParams(location.search);
    for (const name of ['page', 'sort', 'order', 'ownerId', 'status'])
      params.delete(name);
    if (tab === 'done') params.set('status', 'done');
    const target = tab === 'mine' || !canViewAll ? 'mine' : 'all';
    return { pathname: `${listsPath}/${target}`, search: params.toString() };
  };
  const shownTab: TaskTab = onlyDone ? 'done' : view;
  const tabs: readonly {
    readonly tab: TaskTab;
    readonly total: number | undefined;
  }[] = [
    { tab: 'mine', total: counts.mine },
    ...(canViewAll ? [{ tab: 'all' as const, total: counts.todo }] : []),
    { tab: 'done', total: counts.done },
  ];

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

  const now = useNow();
  // No table on screen: the instance only drives the pagination below the rows, reading and writing the URL's page as
  // every list does.
  // eslint-disable-next-line react-hooks/incompatible-library
  const pager = useReactTable<TaskSummary>({
    data: rows ?? [],
    columns: [],
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    autoResetPageIndex: false,
    rowCount: total ?? 0,
    state: { pagination: tableState.paginationState },
    onPaginationChange: tableState.onPaginationChange,
  });

  function renderEmpty() {
    if (probe.any === false)
      return view === 'all' ? (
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

    if (onlyDone)
      return (
        <TasksEmpty
          title={t('tasks.empty.doneTitle')}
          description={t('tasks.empty.doneDescription')}
        />
      );

    if (view === 'mine')
      return (
        <TasksEmpty
          title={t('tasks.empty.todoTitle')}
          description={t('tasks.empty.mineTodoDescription')}
          action={
            <Button
              variant='outline'
              onClick={() => changeParams({ status: 'done' })}
            >
              {t('tasks.empty.showDone')}
            </Button>
          }
        />
      );

    return (
      <TasksEmpty
        title={t('tasks.empty.todoTitle')}
        description={t('tasks.empty.allTodoDescription')}
        action={
          // Nothing left to do, so what was done: the Done tab.
          <Button
            variant='outline'
            render={<Link to={tabTarget('done')} />}
            nativeButton={false}
          >
            {t('tasks.empty.showDone')}
          </Button>
        }
      />
    );
  }
  function renderContent() {
    let content: ReactElement;
    // The rows begin right under the toolbar; anything else in their place (an empty state, a failure) stands clear of it.
    let standsClear = true;
    if (error) {
      content = <LoadError error={error} onRetry={reload} />;
    } else if (deciding) {
      standsClear = false;
      content = <TaskRowsSkeleton />;
    } else if (total === 0 && !rowsFiltered) {
      content = renderEmpty();
    } else if ((rows ?? []).length === 0) {
      content = (
        <div className='flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-sm text-muted-foreground'>
          <span>{t('listFeedback.noResults')}</span>
          <Button variant='link' size='sm' onClick={clearFilters}>
            {t('listFeedback.clear')}
          </Button>
        </div>
      );
    } else {
      standsClear = false;
      content = (
        <div className='flex flex-col gap-4'>
          <ul
            aria-label={t('tasks.title')}
            className={cn(
              ROW_STACK,
              'transition-opacity',
              loading && 'opacity-60',
            )}
          >
            {(rows ?? []).map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                now={now}
                busy={toggling !== null}
                onToggle={handle.can ? toggle : undefined}
                onDelete={deletePermission.can ? setDeleting : undefined}
                to={{
                  pathname: encodeURIComponent(task.id),
                  search: location.search,
                }}
              />
            ))}
          </ul>
          <DataTablePagination
            table={pager}
            pageSizeOptions={PAGE_SIZES}
            showSelectedCount={false}
            disabled={loading}
          />
        </div>
      );
    }

    return { content, standsClear };
  }
  const { content, standsClear } = renderContent();
  function taskFilters(): FilterDimension[] {
    // The filters, a menu in the header (the keyword in its search box at the top). The status is the tabs', so it is not
    // here; the due time is asked of what is still to do, so the Done tab goes without it.
    return [
      ...(onlyDone
        ? []
        : [
            {
              key: 'due',
              label: t('tasks.fields.dueAt'),
              options: DUE_FILTERS.map((value) => ({
                value,
                label: t(`tasks.due.${value}`),
                // Past due wears the clock the rows show by an overdue task; the others have no mark of their own.
                icon:
                  value === 'overdue' ? (
                    <ClockAlertIcon
                      aria-hidden='true'
                      className='size-3.5 shrink-0 text-destructive'
                    />
                  ) : undefined,
              })),
              value: due ?? null,
              onChange: (value: string | null) => changeParams({ due: value }),
            },
          ]),
      ...(view === 'all'
        ? [
            {
              key: 'ownerId',
              label: t('tasks.fields.owner'),
              options: (owners.data?.data ?? []).map((person) => ({
                value: person.id,
                label: person.name,
                // Each person as their avatar shows them on the rows, so the eye finds them by it.
                icon: (
                  <InitialAvatar
                    id={person.id}
                    name={person.name}
                    size='sm'
                    className='data-[size=sm]:size-5'
                  />
                ),
              })),
              value: ownerId ?? null,
              valueLabel: ownerName,
              onChange: (value: string | null) =>
                changeParams({ ownerId: value }),
              search: {
                value: ownerQuery,
                onChange: setOwnerQuery,
                placeholder: t('tasks.owner.placeholder'),
              },
            },
          ]
        : []),
      {
        key: 'platform',
        label: t('tasks.fields.integration'),
        options: PLATFORM_FILTERS.map((value) => ({
          value,
          label:
            value === 'internal'
              ? t('tasks.integration.none')
              : t(platformCopyKey(value, 'name')),
          icon:
            value === 'internal' ? undefined : (
              <PlatformMark platform={value} className='size-4 shrink-0' />
            ),
        })),
        value: platform ?? null,
        onChange: (value: string | null) => changeParams({ platform: value }),
      },
    ];
  }
  const filterDimensions = taskFilters();
  const filterKeyword = {
    applied: search,
    inputProps,
    onClear: () => clear(),
    placeholder: t('listToolbar.searchIn.tasks'),
  };
  const filtersApplied =
    Boolean(search) ||
    filterDimensions.some((dimension) => dimension.value !== null);
  const appliedFilters = (
    <AppliedFilters dimensions={filterDimensions} keyword={filterKeyword} />
  );

  const sortOffered = (TASK_SORTS as readonly string[]).includes(sortKey(sort));

  function renderToolbar() {
    return (
      <div
        className={cn(
          '-mx-4 sm:-mx-6 flex flex-wrap items-center gap-x-6 gap-y-2 px-4 sm:px-6 pb-3 md:-mx-8 md:px-8',
          // With filters applied their row follows straight on, the one rule under it closing the header.
          !filtersApplied && 'border-b',
        )}
      >
        <PageHeader title={t('tasks.title')} />
        <nav aria-label={t('tasks.views.label')} className={TAB_ROW_NAV}>
          {tabs.map(({ tab, total }) => {
            const target = tabTarget(tab);
            const current = tab === shownTab;
            return (
              <Link
                key={tab}
                aria-current={current ? 'page' : undefined}
                className={tabLinkClassName('default', 'gap-2')}
                to={target}
              >
                {tab === 'mine' ? (
                  <CircleUserRoundIcon
                    aria-hidden='true'
                    className='size-4 shrink-0 text-primary'
                  />
                ) : (
                  <TaskMark done={tab === 'done'} />
                )}
                {t(`tasks.views.${tab}`)}
                {total !== undefined ? (
                  <span className='font-normal text-muted-foreground tabular-nums'>
                    {total}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
        <div className='ml-auto flex flex-wrap items-center gap-1'>
          {loading && rows !== undefined ? (
            <Spinner className='text-muted-foreground' />
          ) : null}
          <FilterMenu
            dimensions={filterDimensions}
            keyword={filterKeyword}
            onClear={clearFilters}
          />
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant='ghost'
                  aria-label={t('tasks.sorts.label')}
                  className='aria-expanded:bg-tint'
                />
              }
            >
              <ArrowDownUpIcon data-icon='inline-start' />
              {/* On a phone the icon alone, so the tools stay on the title's line; the menu says which is chosen. */}
              <span className='max-md:hidden'>
                {sortOffered
                  ? t(`tasks.sorts.${sortKey(sort)}`)
                  : t('tasks.sorts.label')}
              </span>
              <ChevronDownIcon
                data-icon='inline-end'
                className='max-md:hidden'
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-auto min-w-40'>
              <DropdownMenuRadioGroup
                value={sortKey(sort)}
                onValueChange={(value: string) => {
                  const [id = '', order = ''] = value.split(':');
                  tableState.onSortingChange([{ id, desc: order === 'desc' }]);
                }}
              >
                {TASK_SORTS.map((key) => (
                  <DropdownMenuRadioItem key={key} value={key} closeOnClick>
                    {t(`tasks.sorts.${key}`)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    );
  }
  return (
    <PageContainer>
      <div className='flex flex-col @container'>
        {/* The tabs right after the title and the list's tools at the far end, wrapping as they must on a narrow screen. Its rule
            crosses the whole content area, undoing the page's padding. */}

        {renderToolbar()}
        {/* The filters applied, at the top of the list from its left, as on the other lists: a row of their own, ruled
            as the list's rows are. */}
        {filtersApplied ? (
          <div className='-mx-4 sm:-mx-6 flex flex-wrap items-center gap-1.5 border-b px-4 sm:px-6 pb-2 md:-mx-8 md:px-8'>
            {appliedFilters}
          </div>
        ) : null}
        {/* New task is the row at the list's head; a list with no task at all has it in its empty state (L7). */}
        {canCreate && !deciding && !error && !emptyAll ? (
          <QuickCreateTask onChanged={reload} />
        ) : null}
        {standsClear ? <div className='pt-6'>{content}</div> : content}
      </div>
      <DeleteTaskDialog
        task={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={() => {
          setDeleting(null);
          reload();
        }}
      />
      {/* The create dialog and the task page render here and refresh the list through its context. */}
      {/* Out of the flow, so a route's loading placeholder does not lengthen the list for a moment. */}
      <div className={OVER_PAGE_OUTLET}>
        <Outlet context={outletContext} />
      </div>
    </PageContainer>
  );
}
