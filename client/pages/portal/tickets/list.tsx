import { useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { PlusIcon, SearchIcon, TicketIcon } from 'lucide-react';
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
  useNavigate,
  useParams,
  useResolvedPath,
} from 'react-router';

import { DataTablePagination } from '#components/data-table/pagination';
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
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';
import {
  readTableUrlState,
  useTableUrlState,
} from '#hooks/use-table-url-state';
import { useUrlSearch } from '#hooks/use-url-search';
import { cn } from 'cn';

import {
  isAccessDenied,
  isSharingOff,
  usePortal,
} from '../../../layouts/portal-me.js';
import { PortalStatusBadge } from '../../support/badges.js';
import { useTicketFormat } from '../../support/tickets/format.js';
import { FilterSelect } from '../../support/tickets/filter-select.js';
import { RefreshButton } from '../../support/tickets/refresh-button.js';
import { isOneOfValues } from '../../support/tickets/types.js';
import type { ListBody } from '../../support/types.js';
import { useFocusOnReturn } from '../../support/use-focus-on-return.js';
import { PortalLoadError } from '../load-error.js';
import { PORTAL_PAGE } from '../page.js';
import {
  PORTAL_SCOPES,
  type PortalListContext,
  type PortalScope,
  type PortalTicketSummary,
} from '../types.js';

const PAGE_SIZES = [10, 20, 50] as const;
const SORTS = ['lastActivityAt', 'createdAt'] as const;
const TABLE_OPTIONS = {
  defaultPageSize: 20,
  pageSizeOptions: PAGE_SIZES,
  sortColumns: SORTS,
  defaultSorting: [{ id: 'lastActivityAt', desc: true }],
};

/**
 * Route `/portal/tickets/:scope`: the customer's tickets (Mine) or their company's (My company's, only while the company
 * shares tickets), as a list of rows rather than a table — phones first (portal design §3.2, §12). Search, status,
 * sort and page are in the URL; a ticket and the create dialog open over it.
 */
export default function PortalTicketListPage(): ReactElement {
  const { scope = '' } = useParams();
  const { me, meError, reloadMe } = usePortal();
  const location = useLocation();
  const { active } = useListLocation();
  if (meError && !isAccessDenied(meError))
    return (
      <PageContainer className={cn(PORTAL_PAGE, 'max-w-4xl')}>
        <PortalLoadError error={meError} onRetry={reloadMe} />
      </PageContainer>
    );
  // The tabs and the company redirect wait for `/portal/me`, so nothing appears late or is decided early (§3.1).
  if (!me) return <ListSkeleton />;
  const allowed =
    isOneOfValues(PORTAL_SCOPES, scope) &&
    (scope === 'mine' || me.company.shareTickets);
  if (!allowed) {
    if (!active) return <Outlet />;
    return (
      <Navigate
        replace
        to={{ pathname: '/portal/tickets/mine', search: location.search }}
      />
    );
  }
  return (
    <TicketList key={scope} scope={scope} shared={me.company.shareTickets} />
  );
}

function ListSkeleton(): ReactElement {
  const { t } = useTranslation();
  return (
    <PageContainer className={cn(PORTAL_PAGE, 'max-w-4xl')}>
      <div
        role='status'
        aria-label={t('status.loading')}
        className='flex flex-col gap-4'
      >
        <Skeleton className='h-8 w-40' />
        <Skeleton className='h-9 w-full' />
        <Skeleton className='h-16 w-full' />
        <Skeleton className='h-16 w-full' />
      </div>
    </PageContainer>
  );
}

function TicketList({
  scope,
  shared,
}: {
  readonly scope: PortalScope;
  readonly shared: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  const navigate = useNavigate();
  const location = useLocation();
  const format = useTicketFormat();
  const { accessEnded, reloadMe } = usePortal();
  const searchRef = useRef<HTMLInputElement>(null);
  const listsPath = useResolvedPath('..', { relative: 'path' }).pathname;
  const { active } = useListLocation();
  const { searchParams, search, text, inputProps, updateParams, clear } =
    useUrlSearch({ resetParams: ['page'] });
  const statusParam = searchParams.get('status');
  const status =
    statusParam === 'done' || statusParam === 'all' ? statusParam : undefined;
  const { paginationState, sortingState } = readTableUrlState(
    searchParams,
    TABLE_OPTIONS,
  );
  const sort = sortingState[0]?.id === 'createdAt' ? 'createdAt' : undefined;

  function changeParams(values: Record<string, string | null>): void {
    updateParams((params) => {
      for (const [name, value] of Object.entries(values)) {
        if (value) params.set(name, value);
        else params.delete(name);
      }
      params.delete('page');
    });
  }
  const hasFilters = text.trim() !== '' || Boolean(status);
  // The filters start closed; the empty state's "Show done" opens them to focus the status filter.
  const [filtersOpen, setFiltersOpen] = useState(false);
  // The filter toggle: in the header before the create button; the panel, with the search first, under it.
  const toolbar = useListToolbar({
    searchRef,
    activeCount: (search ? 1 : 0) + (status ? 1 : 0),
    open: filtersOpen,
    onOpenChange: setFiltersOpen,
  });
  function clearFilters(): void {
    clear((params) => params.delete('status'));
    searchRef.current?.focus();
  }

  const remote = new URLSearchParams({
    scope,
    ...(search ? { q: search } : {}),
    ...(status ? { status } : {}),
    page: String(paginationState.pageIndex + 1),
    pageSize: String(paginationState.pageSize),
    sort: sort ?? 'lastActivityAt',
    order: 'desc',
  });
  const request = useListData<ListBody<PortalTicketSummary>>(
    `portal/tickets?${remote}`,
    { active, keepPreviousData: true },
  );
  const tableState = useTableUrlState({
    ...TABLE_OPTIONS,
    active,
    revision: request.revision,
    rowCount:
      !request.loading && !request.error ? request.data?.meta.total : undefined,
  });
  const rows = request.data?.data;
  const total = request.data?.meta.total;
  const loading = request.loading && active;
  const shownQuery = new URLSearchParams(request.path.split('?')[1]);
  const rowsFiltered = Boolean(shownQuery.get('q') || shownQuery.get('status'));
  // Design §3.2: an empty Open page is "nothing open" unless the customer has no ticket at all.
  const probe = useListData<ListBody<PortalTicketSummary>>(
    `portal/tickets?scope=${scope}&status=all&pageSize=1`,
    {
      active:
        rows !== undefined && !request.error && total === 0 && !rowsFiltered,
    },
  );
  const probing =
    rows !== undefined && !request.error && total === 0 && !rowsFiltered;
  const any = probing
    ? probe.loading || probe.error || !probe.data
      ? undefined
      : probe.data.meta.total > 0
    : undefined;
  const error =
    tableState.error ?? request.error ?? (probing ? probe.error : undefined);
  const { reload: reloadRows } = request;
  const { reload: reloadProbe } = probe;
  const reload = useCallback(() => {
    reloadRows();
    reloadProbe();
  }, [reloadRows, reloadProbe]);

  // The portal refused: access ended for good, or the company stopped sharing (§3.2).
  useEffect(() => {
    if (isAccessDenied(error)) accessEnded();
    else if (isSharingOff(error)) {
      toaster.show({ type: 'info', title: t('portal.list.sharingOff') });
      reloadMe();
      void navigate(
        { pathname: '/portal/tickets/mine', search: location.search },
        { replace: true },
      );
    }
  }, [error, accessEnded, toaster, t, reloadMe, navigate, location.search]);

  const focusSearch = useCallback(() => searchRef.current?.focus(), []);
  useFocusOnReturn(!active, focusSearch);
  const outletContext = useMemo<PortalListContext>(
    () => ({ reload }),
    [reload],
  );

  // A headless table drives the shared pagination for the row list, as `DataTable` does for its own.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: rows ?? [],
    columns: [],
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    rowCount: total ?? 0,
    state: { pagination: tableState.paginationState },
    onPaginationChange: tableState.onPaginationChange,
  });

  const newButton = (
    <Button
      nativeButton={false}
      render={<Link to={{ pathname: 'new', search: location.search }} />}
    >
      <PlusIcon data-icon='inline-start' />
      {t('portal.list.new')}
    </Button>
  );
  const deciding =
    rows === undefined || (total === 0 && !rowsFiltered && any === undefined);
  const noTicketsAtAll = total === 0 && !rowsFiltered && any === false;

  let content: ReactElement;
  if (error && !isSharingOff(error) && !isAccessDenied(error)) {
    content = <PortalLoadError error={error} onRetry={reload} />;
  } else if (deciding) {
    content = (
      <div
        role='status'
        aria-label={t('status.loading')}
        className='flex flex-col gap-2'
      >
        <Skeleton className='h-16 w-full' />
        <Skeleton className='h-16 w-full' />
        <Skeleton className='h-16 w-full' />
      </div>
    );
  } else if (noTicketsAtAll) {
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <TicketIcon />
          </EmptyMedia>
          <EmptyTitle>{t('portal.list.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {t('portal.list.empty.description')}
          </EmptyDescription>
        </EmptyHeader>
        {/* While the customer has no ticket at all, the action is only here (L7). */}
        <EmptyContent>{newButton}</EmptyContent>
      </Empty>
    );
  } else if (total === 0 && !rowsFiltered) {
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <TicketIcon />
          </EmptyMedia>
          <EmptyTitle>{t('portal.list.openEmpty.title')}</EmptyTitle>
          <EmptyDescription>
            {t('portal.list.openEmpty.description')}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button
            variant='outline'
            onClick={() => {
              changeParams({ status: 'done' });
              // Opens the filters so focus can land on the status filter that now reads Done.
              setFiltersOpen(true);
              requestAnimationFrame(() =>
                document.getElementById('portal-filter-status')?.focus(),
              );
            }}
          >
            {t('portal.list.openEmpty.showDone')}
          </Button>
        </EmptyContent>
      </Empty>
    );
  } else if (total === 0) {
    content = (
      <div className='flex flex-col items-center gap-2 rounded-lg border p-8 text-sm text-muted-foreground'>
        <span>{t('portal.list.noResults')}</span>
        <Button variant='link' size='sm' onClick={clearFilters}>
          {t('portal.list.clear')}
        </Button>
      </div>
    );
  } else {
    content = (
      <div className='flex flex-col gap-3'>
        <ul
          aria-busy={loading || undefined}
          className='flex flex-col divide-y rounded-lg border bg-card'
        >
          {(rows ?? []).map((row) => {
            const replyIsLatest =
              row.lastSupportReplyAt !== null &&
              row.lastSupportReplyAt >= row.lastActivityAt;
            return (
              <li key={row.id}>
                <Link
                  to={{
                    pathname: encodeURIComponent(row.id),
                    search: location.search,
                  }}
                  className='flex items-start gap-3 px-4 py-3 outline-none transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:ring-3 focus-visible:ring-ring/50'
                >
                  <span className='flex min-w-0 flex-1 flex-col gap-1'>
                    <span className='font-medium break-words'>{row.title}</span>
                    <span className='text-xs text-muted-foreground'>
                      {[
                        format.number(row.number),
                        scope === 'company'
                          ? t('portal.list.by', { name: row.contact.name })
                          : null,
                        replyIsLatest && row.lastSupportReplyAt
                          ? t('portal.list.replied', {
                              time: format.dateTime(row.lastSupportReplyAt),
                            })
                          : t('portal.list.activity', {
                              time: format.dateTime(row.lastActivityAt),
                            }),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <PortalStatusBadge status={row.customerStatus} />
                </Link>
              </li>
            );
          })}
        </ul>
        <DataTablePagination
          table={table}
          pageSizeOptions={PAGE_SIZES}
          showSelectedCount={false}
          disabled={loading}
        />
      </div>
    );
  }

  const tabClass = cn(
    buttonVariants({ variant: 'ghost', size: 'sm' }),
    'text-muted-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground',
  );
  const tabTarget = (tab: PortalScope) => {
    const params = new URLSearchParams(location.search);
    params.delete('page');
    return { pathname: `${listsPath}/${tab}`, search: params.toString() };
  };

  return (
    <PageContainer className={cn(PORTAL_PAGE, 'max-w-4xl')}>
      <PageHeader
        title={t('portal.list.title')}
        actions={
          <>
            {loading && rows !== undefined ? (
              <Spinner className='text-muted-foreground' />
            ) : null}
            {toolbar.toggle}
            {!deciding && !noTicketsAtAll && !error ? newButton : null}
            <RefreshButton loading={loading} onRefresh={reload} />
          </>
        }
      />
      {shared ? (
        <nav
          aria-label={t('portal.list.tabs.label')}
          className='flex flex-wrap gap-1 border-b pb-2'
        >
          {(['mine', 'company'] as const).map((tab) => (
            <NavLink key={tab} className={tabClass} to={tabTarget(tab)}>
              {t(`portal.list.tabs.${tab}`)}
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
              placeholder={t('portal.list.search.placeholder')}
              aria-label={t('portal.list.search.label')}
            />
          </InputGroup>
        }
        filters={
          <>
            <div className='grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto'>
              <FilterSelect
                id='portal-filter-status'
                className='w-full sm:w-40'
                value={status === 'all' ? 'any' : status}
                allLabel={t('portal.list.status.open')}
                groups={[
                  {
                    options: [
                      { value: 'done', label: t('portal.list.status.done') },
                      { value: 'any', label: t('portal.list.status.all') },
                    ],
                  },
                ]}
                onChange={(value) =>
                  changeParams({ status: value === 'any' ? 'all' : value })
                }
                aria-label={t('portal.list.status.label')}
              />
              <FilterSelect
                className='w-full sm:w-40'
                value={sort}
                allLabel={t('portal.list.sort.activity')}
                groups={[
                  {
                    options: [
                      {
                        value: 'createdAt',
                        label: t('portal.list.sort.created'),
                      },
                    ],
                  },
                ]}
                onChange={(value) =>
                  changeParams(
                    value
                      ? { sort: 'createdAt', order: 'desc' }
                      : { sort: null, order: null },
                  )
                }
                aria-label={t('portal.list.sort.label')}
              />
            </div>
            {hasFilters ? (
              <Button variant='ghost' onClick={clearFilters}>
                {t('portal.list.clear')}
              </Button>
            ) : null}
          </>
        }
      />
      {content}
      {/* The create dialog and a ticket's page open over the list and refresh it through its context. */}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}
