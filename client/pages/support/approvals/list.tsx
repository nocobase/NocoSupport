import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnSort } from '@tanstack/react-table';
import { PlusIcon, StampIcon } from 'lucide-react';
import { type ReactElement, type ReactNode, useCallback, useMemo } from 'react';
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
import { type FilterDimension, FilterMenu } from '#components/filter-menu';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button, buttonVariants } from '#components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';
import {
  readTableUrlState,
  useTableUrlState,
} from '#hooks/use-table-url-state';
import { useUrlSearch } from '#hooks/use-url-search';
import { cn } from 'cn';

import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import { RefreshButton } from '../tickets/refresh-button.js';
import { isOneOfValues } from '../tickets/types.js';
import type { ListBody } from '../types.js';
import { useFocusOnReturn } from '../use-focus-on-return.js';
import { APPROVAL_SORTABLE, useApprovalColumns } from './columns.js';
import { useApprovalFormat } from './format.js';
import { useApprovalPermissions } from './permissions.js';
import {
  APPROVAL_STATES,
  APPROVAL_VIEWS,
  type ApprovalItem,
  type ApprovalsOutletContext,
  type ApprovalSummary,
  type ApprovalView,
} from './types.js';

const PAGE_SIZES = [10, 20, 50] as const;
/** Each view's default order (design §3.2, §12): Assigned to me is a queue, oldest submitted first; the others newest first. */
const DEFAULT_SORT: Record<ApprovalView, ColumnSort> = {
  approver: { id: 'submittedAt', desc: false },
  mine: { id: 'updatedAt', desc: true },
  all: { id: 'updatedAt', desc: true },
};
const tableOptions = (view: ApprovalView) => ({
  defaultPageSize: 20,
  pageSizeOptions: PAGE_SIZES,
  sortColumns: APPROVAL_SORTABLE,
  defaultSorting: [DEFAULT_SORT[view]],
});
/** The list's own filters: what Clear filters removes. */
const FILTERS = ['status', 'itemId'] as const;

/**
 * Route `/approvals/:view`: Assigned to me, Requested by me or All as a tab, with a Filters menu and server paging (design §3.2). The
 * approval page and the create dialog open over it through its Outlet.
 */
export default function ApprovalListPage(): ReactElement {
  const { view: viewParam = '' } = useParams();
  const { active } = useListLocation();
  const location = useLocation();
  const { views, pending } = useApprovalPermissions();
  const allowed = isOneOfValues(APPROVAL_VIEWS, viewParam)
    ? views.includes(viewParam)
    : false;
  if (pending) return <TableSkeleton />;
  if (!allowed || !isOneOfValues(APPROVAL_VIEWS, viewParam)) {
    const first = views[0];
    // The page above shows the no-view state when nothing is allowed.
    if (!first) return <TableSkeleton />;
    if (active)
      return (
        <Navigate
          replace
          relative='path'
          to={{ pathname: `../${first}`, search: location.search }}
        />
      );
    return <ApprovalList view={first} views={views} />;
  }
  return <ApprovalList key={viewParam} view={viewParam} views={views} />;
}

function ApprovalList({
  view,
  views,
}: {
  readonly view: ApprovalView;
  readonly views: readonly ApprovalView[];
}): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const format = useApprovalFormat();
  const listsPath = useResolvedPath('..', { relative: 'path' }).pathname;
  const { active } = useListLocation();
  const { canCreate } = useApprovalPermissions();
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
  const remoteStatus = queue
    ? status === 'all'
      ? undefined
      : (status ?? 'pending')
    : status === 'all'
      ? undefined
      : status;
  const itemId = read('itemId');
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
    ...(itemId ? { itemId } : {}),
    page: String(paginationState.pageIndex + 1),
    pageSize: String(paginationState.pageSize),
    sort: sort.id,
    order: sort.desc ? 'desc' : 'asc',
  });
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
    Boolean(shownQuery.get('q') || shownQuery.get('itemId')) ||
    (queue
      ? shownQuery.get('status') !== 'pending'
      : Boolean(shownQuery.get('status')));
  // Assigned to me empty under its default Pending: does the viewer have any approval to decide at all (design §3.2)?
  const probeNeeded =
    queue &&
    rows !== undefined &&
    !request.error &&
    total === 0 &&
    !rowsFiltered &&
    shownQuery.get('view') === view;
  const probe = useListData<ListBody<ApprovalSummary>>(
    'approvals?view=approver&pageSize=1',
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
  const reload = useCallback(() => {
    reloadRows();
    reloadProbe();
  }, [reloadRows, reloadProbe]);

  // The item filter's options; restoring `itemId` from the URL names it from here (T1.2).
  const items = useListData<{ data: ApprovalItem[] }>('approvalItems');
  const itemsDenied = statusOf(items.error) === 403;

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
  // L7: on Requested by me and All an empty list carries New approval in its empty state; Assigned to me is a queue and keeps it in the
  // header (design §12).
  const actionInEmptyState = !queue && unfilteredEmpty;
  const columns = useApprovalColumns();

  let content: ReactElement;
  if (error) {
    content = <LoadError error={error} onRetry={reload} />;
  } else if (deciding) {
    content = <TableSkeleton />;
  } else if (unfilteredEmpty && queue && anyAssigned) {
    content = (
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
  } else if (unfilteredEmpty && queue) {
    content = (
      <ApprovalsEmpty
        title={t('approvals.empty.approverTitle')}
        description={t('approvals.empty.approverDescription')}
      />
    );
  } else if (unfilteredEmpty) {
    content = (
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
          rowsFiltered ? (
            <div className='flex flex-col items-center gap-2'>
              <span>{t('approvals.noResults')}</span>
              <Button variant='link' size='sm' onClick={clearFilters}>
                {t('support.filters.clear')}
              </Button>
            </div>
          ) : null
        }
      />
    );
  }

  const itemOptions = (items.data?.data ?? []).map((item) => ({
    value: item.id,
    label: item.enabled
      ? format.itemName(item)
      : t('approvals.form.itemDisabledSuffix', {
          name: format.itemName(item),
        }),
  }));
  // The filters, a menu in the header (the keyword in its search box at the top). On Assigned to me no value is Pending, its default, and All
  // statuses is `status=all`; drafts never reach it. Elsewhere no value is every status.
  const filterDimensions: FilterDimension[] = [
    {
      key: 'status',
      label: t('approvals.fields.status'),
      options: queue
        ? [
            { value: 'approved', label: t('approvals.status.approved') },
            { value: 'rejected', label: t('approvals.status.rejected') },
            { value: 'withdrawn', label: t('approvals.status.withdrawn') },
            { value: 'all', label: t('approvals.status.all') },
          ]
        : APPROVAL_STATES.map((state) => ({
            value: state,
            label: t(`approvals.status.${state}`),
          })),
      value: queue
        ? (status ?? null)
        : status === 'all'
          ? null
          : (status ?? null),
      onChange: (value) => changeParams({ status: value }),
    },
    // Without item view there is no item filter; items that failed to load leave it out unless one is applied.
    ...(itemsDenied || (items.error && !itemId)
      ? []
      : [
          {
            key: 'itemId',
            label: t('approvals.fields.item'),
            options: itemOptions,
            value: itemId ?? null,
            valueLabel: itemId ? t('tickets.filters.unknown') : undefined,
            onChange: (value: string | null) => changeParams({ itemId: value }),
          },
        ]),
  ];

  return (
    <PageContainer>
      <PageHeader
        title={t('approvals.title')}
        actions={
          <>
            {loading && rows !== undefined ? (
              <Spinner className='text-muted-foreground' />
            ) : null}
            {/* The filters, then the primary action and Refresh on the right. */}
            <FilterMenu
              dimensions={filterDimensions}
              keyword={{
                applied: search,
                inputProps,
                onClear: () => clear(),
                placeholder: t('listToolbar.searchIn.approvals'),
              }}
              onClear={clearFilters}
            />
            {/* Decided from loaded data: none while deciding, none while the empty state carries it (L7). */}
            {canCreate && !deciding && !error && !actionInEmptyState
              ? createButton
              : null}
            <RefreshButton loading={loading} onRefresh={reload} />
          </>
        }
      />
      {views.length > 1 ? (
        <nav
          aria-label={t('approvals.views.label')}
          className='flex flex-wrap gap-1 border-b pb-2'
        >
          {views.map((tab) => (
            <NavLink
              key={tab}
              className={cn(
                buttonVariants({ variant: 'ghost', size: 'sm' }),
                'text-muted-foreground aria-[current=page]:bg-tint aria-[current=page]:text-foreground',
              )}
              to={tabTarget(tab)}
            >
              {t(`approvals.views.${tab}`)}
            </NavLink>
          ))}
        </nav>
      ) : null}
      {content}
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
