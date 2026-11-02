import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnSort } from '@tanstack/react-table';
import { PlusIcon, SearchIcon, StampIcon } from 'lucide-react';
import {
  type ReactElement,
  type ReactNode,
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
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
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

import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import { FilterSelect } from '../tickets/filter-select.js';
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
const FILTERS = ['q', 'status', 'itemId'] as const;

/**
 * Route `/approvals/:view`: Assigned to me, Requested by me or All as a tab, with search, filters and server paging (design §3.2). The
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
  const searchRef = useRef<HTMLInputElement>(null);
  const listsPath = useResolvedPath('..', { relative: 'path' }).pathname;
  const { active } = useListLocation();
  const { canCreate } = useApprovalPermissions();
  const options = tableOptions(view);

  const { searchParams, search, text, inputProps, updateParams, clear } =
    useUrlSearch({ resetParams: ['page'] });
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

  const statusFiltered = queue
    ? status !== undefined
    : Boolean(status && status !== 'all');
  const hasFilters = text.trim() !== '' || Boolean(itemId) || statusFiltered;
  // The filters start closed; the empty state's "Show all" opens them to focus the status filter.
  const [filtersOpen, setFiltersOpen] = useState(false);
  // The filter toggle: in the header before the create button; the panel, with the search first, under it.
  const toolbar = useListToolbar({
    searchRef,
    activeCount: [search, itemId, statusFiltered].filter(Boolean).length,
    open: filtersOpen,
    onOpenChange: setFiltersOpen,
  });
  function clearFilters(): void {
    clear((params) => {
      for (const name of FILTERS) params.delete(name);
    });
    searchRef.current?.focus();
  }

  const remote = new URLSearchParams({
    view,
    ...(search ? { q: search } : {}),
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
  // What the rows on screen were asked with: a search, an item, or a status other than the view's default.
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

  const focusSearchAfterReloadRef = useRef(false);
  useEffect(() => {
    if (loading || !focusSearchAfterReloadRef.current) return;
    focusSearchAfterReloadRef.current = false;
    searchRef.current?.focus();
  }, [loading]);
  const focusAfterApprovalDelete = useCallback(() => {
    requestAnimationFrame(() => searchRef.current?.focus());
    window.setTimeout(() => {
      if (document.activeElement === document.body) searchRef.current?.focus();
    }, 400);
  }, []);
  const focusSearch = useCallback(() => searchRef.current?.focus(), []);
  useFocusOnReturn(!active, focusSearch);
  // New approval opened by its URL has no trigger to hand focus back to: once the list is the deepest view again and
  // nothing holds focus, the search box takes it (A6).
  const ownPath = location.pathname;
  const previousPathRef = useRef(ownPath);
  useEffect(() => {
    const previous = previousPathRef.current;
    previousPathRef.current = ownPath;
    // Only the create dialog: an approval's page hands focus back to its row (useFocusOnReturn).
    if (previous !== `${ownPath}/new`) return;
    const timer = window.setTimeout(() => {
      if (document.activeElement === document.body) focusSearch();
    }, 400);
    return () => window.clearTimeout(timer);
  }, [ownPath, focusSearch]);
  const outletContext = useMemo<ApprovalsOutletContext>(
    () => ({ reload, focusAfterApprovalDelete }),
    [reload, focusAfterApprovalDelete],
  );

  // A tab switch keeps the search and the item; the status, sort and page belong to the view.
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
  } else if (unfilteredEmpty && queue && anyAssigned) {
    content = (
      <ApprovalsEmpty
        title={t('approvals.empty.pendingTitle')}
        description={t('approvals.empty.pendingDescription')}
        action={
          <Button
            variant='outline'
            onClick={() => {
              changeParams({ status: 'all' });
              // Opens the filters so focus can land on the status filter that now reads All statuses.
              setFiltersOpen(true);
              requestAnimationFrame(() =>
                document.getElementById('approvals-filter-status')?.focus(),
              );
            }}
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

  return (
    <PageContainer>
      <PageHeader
        title={t('approvals.title')}
        actions={
          <>
            {loading && rows !== undefined ? (
              <Spinner className='text-muted-foreground' />
            ) : null}
            {toolbar.toggle}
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
                'text-muted-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground',
              )}
              to={tabTarget(tab)}
            >
              {t(`approvals.views.${tab}`)}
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
              placeholder={t('approvals.search.placeholder')}
              aria-label={t('approvals.search.label')}
            />
          </InputGroup>
        }
        filters={
          <>
            <FilterSelect
              id='approvals-filter-status'
              // Assigned to me: Pending is the default ("all" of the control), All statuses travels as `any`, and drafts never reach it.
              value={queue ? (status === 'all' ? 'any' : status) : status}
              allLabel={
                queue
                  ? t('approvals.status.pending')
                  : t('approvals.status.all')
              }
              groups={[
                {
                  options: queue
                    ? [
                        {
                          value: 'approved',
                          label: t('approvals.status.approved'),
                        },
                        {
                          value: 'rejected',
                          label: t('approvals.status.rejected'),
                        },
                        {
                          value: 'withdrawn',
                          label: t('approvals.status.withdrawn'),
                        },
                        { value: 'any', label: t('approvals.status.all') },
                      ]
                    : APPROVAL_STATES.map((state) => ({
                        value: state,
                        label: t(`approvals.status.${state}`),
                      })),
                },
              ]}
              onChange={(value) =>
                changeParams({ status: value === 'any' ? 'all' : value })
              }
              aria-label={t('approvals.status.label')}
            />
            {itemsDenied ? null : items.error ? (
              <span className='inline-flex items-center gap-2 text-sm text-destructive'>
                {t('approvals.form.itemsFailed')}
                <Button
                  variant='link'
                  size='sm'
                  className='h-auto p-0'
                  onClick={items.reload}
                >
                  {t('status.retry')}
                </Button>
              </span>
            ) : (
              <FilterSelect
                value={itemId}
                allLabel={t('approvals.itemFilter.all')}
                groups={[{ options: itemOptions }]}
                onChange={(value) => changeParams({ itemId: value })}
                aria-label={t('approvals.itemFilter.label')}
              />
            )}
            {hasFilters ? (
              <Button variant='ghost' onClick={clearFilters}>
                {t('support.filters.clear')}
              </Button>
            ) : null}
          </>
        }
      />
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
