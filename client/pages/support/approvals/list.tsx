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
  LayersIcon,
  type LucideIcon,
  PlusIcon,
  StampIcon,
} from 'lucide-react';
import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useMemo,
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
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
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
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import { isOneOfValues } from '../tickets/types.js';
import { ApprovalStatusMark } from '../badges.js';
import type { ListBody } from '../types.js';
import { useFocusOnReturn } from '../use-focus-on-return.js';
import { useApprovalsChanged } from '../live.js';
import { loadedOnOpen, useLoadedOnOpen } from '../use-loaded-on-open.js';
import { useDefaultView } from './default-view.js';
import { useApprovalFormat } from './format.js';
import { ApprovalRow, ApprovalRowsSkeleton } from './list-rows.js';
import { useApprovalPermissions } from './permissions.js';
import {
  APPROVAL_ITEMS,
  APPROVAL_STATES,
  APPROVAL_VIEWS,
  type ApprovalState,
  type ApprovalsOutletContext,
  type ApprovalSummary,
  type ApprovalView,
} from './types.js';

const PAGE_SIZES = [10, 20, 50] as const;

const inlineFormSource = loadedOnOpen(() =>
  import('./form.js').then((module) => module.ApprovalInlineForm),
);
/** Each view's default order: Assigned to me is a queue, the longest waiting first; the others the latest first. */
const DEFAULT_SORT: Record<ApprovalView, ColumnSort> = {
  approver: { id: 'updatedAt', desc: false },
  mine: { id: 'updatedAt', desc: true },
  all: { id: 'updatedAt', desc: true },
};
const tableOptions = (view: ApprovalView) => ({
  defaultPageSize: 20,
  pageSizeOptions: PAGE_SIZES,
  sortColumns: ['updatedAt', 'number', 'status'],
  defaultSorting: [DEFAULT_SORT[view]],
});
/** The orders the sort menu offers, as `<column>:<order>`. */
const APPROVAL_SORTS = [
  'updatedAt:asc',
  'updatedAt:desc',
  'number:desc',
] as const;
const sortKey = (sort: ColumnSort): string =>
  `${sort.id}:${sort.desc ? 'desc' : 'asc'}`;
/** Each view's mark on its tab. */
const VIEW_ICONS: Record<ApprovalView, LucideIcon> = {
  approver: StampIcon,
  mine: CircleUserRoundIcon,
  all: LayersIcon,
};
/** The list's own filters: what Clear filters removes. */
const FILTERS = ['status', 'item'] as const;

/**
 * Route `/approvals/:view`: Assigned to me, Created by me or All as a tab, with a Filters menu and server paging. The
 * approval page and the create dialog open over it through its Outlet.
 */
export default function ApprovalListPage(): ReactElement {
  const { view: viewParam = '' } = useParams();
  const { active } = useListLocation();
  const location = useLocation();
  const { views, pending } = useApprovalPermissions();
  const totals = useApprovalCounts(views, active && !pending);
  const allowed =
    isOneOfValues(APPROVAL_VIEWS, viewParam) && views.includes(viewParam);
  // Also with an approval open over it: a link to one in a view the reader does not have, such as All, opens it over
  // the view they do.
  const listPath = useResolvedPath('.').pathname.replace(/\/$/u, '');
  const here = `${location.pathname}/`.startsWith(`${listPath}/`);
  const fallback = useDefaultView(here && !pending && !allowed);
  if (pending || (!allowed && !fallback)) return <TableSkeleton />;
  if (!allowed)
    // `/approvals/<number>` is how the plugin's notifications name an approval: it opens over a view.
    return (
      <Navigate
        replace
        to={{
          pathname: `${listPath.slice(0, listPath.lastIndexOf('/'))}/${fallback}${
            /^\d+$/u.test(viewParam) ? `/${viewParam}` : ''
          }${location.pathname.slice(listPath.length)}`,
          search: location.search,
        }}
      />
    );
  return (
    <ApprovalList key={viewParam} view={viewParam} views={views} {...totals} />
  );
}

function useApprovalCounts(views: readonly ApprovalView[], active: boolean) {
  // Each tab's count beside its name, as the tasks tabs have: Assigned to me counts what waits, the others everything.
  const approverCount = useListData<ListBody<ApprovalSummary>>(
    'approvals?view=approver&status=running&countOnly=true',
    { active: active && views.includes('approver') },
  );
  const mineCount = useListData<ListBody<ApprovalSummary>>(
    'approvals?view=mine&countOnly=true',
    { active: active && views.includes('mine') },
  );
  const allCount = useListData<ListBody<ApprovalSummary>>(
    'approvals?view=all&countOnly=true',
    { active: active && views.includes('all') },
  );
  const counts: Partial<Record<ApprovalView, number>> = {
    approver: approverCount.data?.meta.total,
    mine: mineCount.data?.meta.total,
    all: allCount.data?.meta.total,
  };
  const { reload: reloadApproverCount } = approverCount;
  const { reload: reloadMineCount } = mineCount;
  const { reload: reloadAllCount } = allCount;
  const reloadCounts = useCallback(() => {
    reloadApproverCount();
    reloadMineCount();
    reloadAllCount();
  }, [reloadApproverCount, reloadMineCount, reloadAllCount]);

  return { counts, reloadCounts };
}

function useApprovalQuery(view: ApprovalView) {
  const options = tableOptions(view);

  const { searchParams, search, inputProps, updateParams, clear } =
    useUrlSearch({
      resetParams: ['page'],
    });
  const read = (name: string) => searchParams.get(name) || undefined;
  const statusParam = read('status');
  // On Assigned to me no `status` means Pending and `status=all` every status; elsewhere no `status` is every status.
  const status =
    statusParam === 'all' || isOneOfValues(APPROVAL_STATES, statusParam)
      ? statusParam
      : undefined;
  const queue = view === 'approver';

  const remoteStatus =
    status === 'all' ? undefined : (status ?? (queue ? 'running' : undefined));
  const item = read('item');
  const { paginationState, sortingState } = readTableUrlState(
    searchParams,
    options,
  );
  const sort = sortingState[0] ?? DEFAULT_SORT[view];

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
    ...(remoteStatus ? { status: remoteStatus } : {}),
    ...(isOneOfValues(APPROVAL_ITEMS, item) ? { item } : {}),
    page: String(paginationState.pageIndex + 1),
    pageSize: String(paginationState.pageSize),
    sort: sort.id,
    order: sort.desc ? 'desc' : 'asc',
  });

  return {
    remote,
    options,
    queue,
    status,
    item,
    sort,
    search,
    inputProps,
    changeParams,
    clearFilters,
    clear,
  };
}

function useApprovalRows(
  view: ApprovalView,
  active: boolean,
  { remote, options, queue }: ReturnType<typeof useApprovalQuery>,
) {
  const request = useListData<ListBody<ApprovalSummary>>(
    `approvals?${remote}`,
    { active, keepPreviousData: true },
  );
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
  // What the rows on screen were asked with: an item, or a status other than the view's default.
  const rowsFiltered =
    Boolean(shownQuery.get('q') || shownQuery.get('item')) ||
    (queue
      ? shownQuery.get('status') !== 'running'
      : Boolean(shownQuery.get('status')));
  // Assigned to me empty under its default Pending: does the viewer have any approval to decide at all?
  const probeNeeded =
    queue &&
    rows !== undefined &&
    !request.error &&
    total === 0 &&
    !rowsFiltered &&
    shownQuery.get('view') === view;
  const probe = useListData<ListBody<ApprovalSummary>>(
    'approvals?view=approver&countOnly=true',
    { active: probeNeeded },
  );
  const anyAssigned = !probeNeeded
    ? undefined
    : probe.loading || probe.error || !probe.data
      ? undefined
      : probe.data.meta.total > 0;
  const error =
    tableState.error ??
    request.error ??
    (probeNeeded && !probe.loading ? probe.error : undefined);
  const { reload: reloadRows } = request;
  const { reload: reloadProbe } = probe;

  return {
    tableState,
    loading,
    rows,
    total,
    rowsFiltered,
    probeNeeded,
    anyAssigned,
    error,
    reloadRows,
    reloadProbe,
  };
}

function ApprovalList({
  counts,
  reloadCounts,
  view,
  views,
}: {
  readonly view: ApprovalView;
  readonly views: readonly ApprovalView[];
} & ReturnType<typeof useApprovalCounts>): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const format = useApprovalFormat();
  const listsPath = useResolvedPath('..', { relative: 'path' }).pathname;
  const { active } = useListLocation();
  const { canCreate } = useApprovalPermissions();

  // New approval's form, open at the list's head.
  const [creating, setCreating] = useState(false);
  const inlineForm = useLoadedOnOpen(inlineFormSource);
  const InlineForm = inlineForm.Form;

  const query = useApprovalQuery(view);
  const {
    queue,
    status,
    item,
    sort,
    search,
    inputProps,
    changeParams,
    clearFilters,
    clear,
  } = query;
  const {
    tableState,
    loading,
    rows,
    total,
    rowsFiltered,
    probeNeeded,
    anyAssigned,
    error,
    reloadRows,
    reloadProbe,
  } = useApprovalRows(view, active, query);
  const reload = useCallback(() => {
    reloadRows();
    reloadProbe();
    reloadCounts();
  }, [reloadRows, reloadProbe, reloadCounts]);

  // Changed anywhere, by anyone: the rows and the counts read again.
  useApprovalsChanged(() => reload(), active);

  // Without a search box, an approval's page closing hands focus back to its row only (useFocusOnReturn).
  const focusNothing = useCallback(() => undefined, []);
  useFocusOnReturn(!active, focusNothing);
  const outletContext = useMemo<ApprovalsOutletContext>(
    () => ({ reload }),
    [reload],
  );

  // A tab switch keeps the item; the status, sort and page belong to the view.
  const tabTarget = (tab: ApprovalView) => {
    const params = new URLSearchParams(location.search);
    for (const name of ['page', 'sort', 'order', 'status']) params.delete(name);
    return { pathname: `${listsPath}/${tab}`, search: params.toString() };
  };

  const createButton = (
    <Button
      render={<Link to={{ pathname: 'new', search: location.search }} />}
      nativeButton={false}
    >
      <PlusIcon data-icon='inline-start' />
      {t('approvals.new')}
    </Button>
  );

  const deciding =
    rows === undefined || (probeNeeded && anyAssigned === undefined);
  const unfilteredEmpty = total === 0 && !rowsFiltered;
  // L7: on Created by me and All an empty list carries New approval in its empty state; Assigned to me is a queue and keeps it at
  // the list's head.
  const actionInEmptyState = !queue && unfilteredEmpty;
  // Only the pager reads it, as the tasks list's does: nothing is memoised from what it returns.
  // eslint-disable-next-line react-hooks/incompatible-library
  const pager = useReactTable<ApprovalSummary>({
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
    if (queue && anyAssigned)
      return (
        <ApprovalsEmpty
          title={t('approvals.empty.pendingTitle')}
          description={t('approvals.empty.pendingDescription')}
          action={
            <Button
              variant='outline'
              // The Filters menu then shows Status as All statuses.
              onClick={() => changeParams({ status: 'all' })}
            >
              {t('approvals.empty.showAll')}
            </Button>
          }
        />
      );

    if (queue)
      return (
        <ApprovalsEmpty
          title={t('approvals.empty.approverTitle')}
          description={t('approvals.empty.approverDescription')}
        />
      );

    return (
      <ApprovalsEmpty
        title={
          view === 'mine'
            ? t('approvals.empty.mineTitle')
            : t('approvals.empty.allTitle')
        }
        description={
          canCreate
            ? view === 'mine'
              ? t('approvals.empty.mineDescription')
              : t('approvals.empty.allDescription')
            : t('approvals.empty.noCreate')
        }
        action={canCreate ? createButton : undefined}
      />
    );
  }

  function renderContent() {
    let content: ReactElement;
    // The rows begin right under the list's head; anything else in their place (an empty state, a failure) stands clear of it.
    let standsClear = true;
    if (error) {
      content = <LoadError error={error} onRetry={reload} />;
    } else if (deciding) {
      standsClear = false;
      content = <ApprovalRowsSkeleton />;
    } else if (unfilteredEmpty) {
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
            aria-label={t('approvals.title')}
            className={cn(
              ROW_STACK,
              'transition-opacity',
              loading && 'opacity-60',
            )}
          >
            {(rows ?? []).map((approval) => (
              <ApprovalRow
                key={approval.id}
                approval={approval}
                to={{
                  pathname: encodeURIComponent(approval.id),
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
  function approvalFilters() {
    // The filters, a menu in the header (the keyword in its search box at the top). On Assigned to me no value is Pending, its default, and All
    // statuses is `status=all`; drafts never reach it. Elsewhere no value is every status.
    // The rows' mark, left out of the option's name, which its label already says.
    const statusIcon = (state: ApprovalState) => (
      <span aria-hidden='true' className='flex'>
        <ApprovalStatusMark status={state} />
      </span>
    );
    const filterDimensions: FilterDimension[] = [
      {
        key: 'status',
        label: t('approvals.fields.status'),
        // Each status with the mark the rows show it by, as the tickets' filters mark their values; All statuses has none.
        options: queue
          ? [
              ...(
                [
                  'returned',
                  'approved',
                  'rejected',
                  'withdrawn',
                  'terminated',
                ] as const
              ).map((state) => ({
                value: state,
                label: t(`approvals.status.${state}`),
                icon: statusIcon(state),
              })),
              { value: 'all', label: t('approvals.status.all') },
            ]
          : APPROVAL_STATES.map((state) => ({
              value: state,
              label: t(`approvals.status.${state}`),
              icon: statusIcon(state),
            })),
        value: queue
          ? (status ?? null)
          : status === 'all'
            ? null
            : (status ?? null),
        onChange: (value) => changeParams({ status: value }),
      },
      {
        key: 'item',
        label: t('approvals.fields.item'),
        options: APPROVAL_ITEMS.map((key) => ({
          value: key,
          label: format.itemName(key),
        })),
        value: isOneOfValues(APPROVAL_ITEMS, item) ? item : null,
        onChange: (value: string | null) => changeParams({ item: value }),
      },
    ];

    return filterDimensions;
  }
  const filterDimensions = approvalFilters();
  const filterKeyword = {
    applied: search,
    inputProps,
    onClear: () => clear(),
    placeholder: t('listToolbar.searchIn.approvals'),
  };
  const filtersApplied =
    Boolean(search) ||
    filterDimensions.some((dimension) => dimension.value !== null);
  const sortOffered = (APPROVAL_SORTS as readonly string[]).includes(
    sortKey(sort),
  );

  function renderToolbar() {
    return (
      <div
        className={cn(
          '-mx-4 sm:-mx-6 flex flex-wrap items-center gap-x-6 gap-y-2 px-4 sm:px-6 pb-3 md:-mx-8 md:px-8',
          // With filters applied their row follows straight on, the one rule under it closing the header.
          !filtersApplied && 'border-b',
        )}
      >
        <PageHeader title={t('approvals.title')} />
        {views.length > 1 ? (
          <nav aria-label={t('approvals.views.label')} className={TAB_ROW_NAV}>
            {views.map((tab) => {
              const Icon = VIEW_ICONS[tab];
              const count = counts[tab];
              return (
                <NavLink
                  key={tab}
                  className={tabLinkClassName('default', 'gap-2')}
                  to={tabTarget(tab)}
                >
                  <Icon
                    aria-hidden='true'
                    className='size-4 shrink-0 text-primary'
                  />
                  {t(`approvals.views.${tab}`)}
                  {count !== undefined ? (
                    <span className='font-normal text-muted-foreground tabular-nums'>
                      {count}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </nav>
        ) : null}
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
                  aria-label={t('approvals.sorts.label')}
                  className='aria-expanded:bg-tint'
                />
              }
            >
              <ArrowDownUpIcon data-icon='inline-start' />
              {/* On a phone the icon alone, as the tasks list's: the menu says which is chosen. */}
              <span className='max-md:hidden'>
                {sortOffered
                  ? t(`approvals.sorts.${sortKey(sort)}`)
                  : t('approvals.sorts.label')}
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
                {APPROVAL_SORTS.map((key) => (
                  <DropdownMenuRadioItem key={key} value={key} closeOnClick>
                    {t(`approvals.sorts.${key}`)}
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
        {/* As the tasks list: the tabs right after the title and the list's tools at the far end, wrapping as they must
            on a narrow screen. Its rule crosses the whole content area, undoing the page's padding. */}
        {renderToolbar()}
        {/* The filters applied, at the top of the list from its left: a row of their own, ruled as the rows are. */}
        {filtersApplied ? (
          <div className='-mx-4 sm:-mx-6 flex flex-wrap items-center gap-1.5 border-b px-4 sm:px-6 pb-2 md:-mx-8 md:px-8'>
            <AppliedFilters
              dimensions={filterDimensions}
              keyword={filterKeyword}
            />
          </div>
        ) : null}
        {/* New approval is the row at the list's head, as New task is, and opens its form there; an empty list carries it
            in its empty state (L7). */}
        {canCreate && !deciding && !error && !actionInEmptyState ? (
          creating && InlineForm ? (
            <InlineForm
              onCreated={() => reload()}
              onClose={() => setCreating(false)}
            />
          ) : (
            <div className='-mx-4 sm:-mx-6 flex h-12 shrink-0 items-center border-b px-4 sm:px-6 md:-mx-8 md:px-8'>
              <Button
                variant='ghost'
                // Pulled left by its padding so the plus stays on the rows' left edge.
                className='-ml-2 font-medium text-muted-foreground hover:bg-tint'
                onPointerEnter={inlineForm.preload}
                onFocus={inlineForm.preload}
                onClick={() => inlineForm.open(() => setCreating(true))}
              >
                <PlusIcon data-icon='inline-start' />
                {t('approvals.new')}
              </Button>
            </div>
          )
        ) : null}
        {standsClear ? <div className='pt-6'>{content}</div> : content}
      </div>
      {/* The create dialog and the approval page render here and refresh the list through its context. */}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}

/** An empty list or view (S2), with the icon every approvals list shares. */
function ApprovalsEmpty({
  title,
  description,
  action,
}: {
  readonly title: string;
  readonly description: string;
  readonly action?: ReactNode;
}): ReactElement {
  return (
    <Empty className='min-h-48 border border-dashed'>
      <EmptyHeader>
        <EmptyMedia variant='icon'>
          <StampIcon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {action ? <EmptyContent>{action}</EmptyContent> : null}
    </Empty>
  );
}
