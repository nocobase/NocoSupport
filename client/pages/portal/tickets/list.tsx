import { useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  PlusIcon,
  ShieldCheckIcon,
  TicketIcon,
} from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  type ReactNode,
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
import { InitialAvatar } from '../../support/initial-avatar.js';
import { useTicketFormat } from '../../support/tickets/format.js';
import { FilterSelect } from '../../support/tickets/filter-select.js';
import { RelativeTime } from '../../support/relative-time.js';
import { isOneOfValues } from '../../support/tickets/types.js';
import type { ListBody } from '../../support/types.js';
import { useFocusOnReturn } from '../../support/use-focus-on-return.js';
import { PortalLoadError } from '../load-error.js';
import { PORTAL_PAGE } from '../page.js';
import {
  type CustomerStatus,
  PORTAL_SCOPES,
  type PortalListContext,
  type PortalOverview,
  type PortalScope,
  type PortalTicketSummary,
} from '../types.js';

const LIST_REFRESH_MS = 60_000;
const CUSTOMER_STATUS_ORDER = [
  'waitingForYou',
  'inProgress',
  'resolved',
  'closed',
] as const satisfies readonly CustomerStatus[];
/** A service's standing, in the colours its badge has elsewhere. */
const SERVICE_STATUS_DOT: Readonly<
  Record<PortalOverview['services'][number]['status'], string>
> = {
  notStarted: 'bg-primary',
  active: 'bg-(--status-success)',
  expiring: 'bg-(--status-warning)',
};
/** A status's colour beside its heading, as its badge has it elsewhere. */
const PORTAL_STATUS_DOT: Readonly<Record<CustomerStatus, string>> = {
  inProgress: 'bg-primary',
  waitingForYou: 'bg-(--status-warning)',
  resolved: 'bg-(--status-success)',
  closed: 'bg-muted-foreground/50',
};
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
 * shares tickets), as a list of rows rather than a table — phones first (portal design §3.2, §12). Every status shows
 * unless a filter narrows it, grouped by status, or by submitter among the company's. Status, sort, grouping and page
 * are in the URL; a ticket and the create dialog open over it.
 */
export default function PortalTicketListPage(): ReactElement {
  const { scope = '' } = useParams();
  const { me, meError, reloadMe } = usePortal();
  const location = useLocation();
  const { active } = useListLocation();
  if (meError && !isAccessDenied(meError))
    return (
      <PageContainer className={cn(PORTAL_PAGE, 'max-w-6xl')}>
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

/** Which greeting the hour calls for, in the customer's own time. */
function partOfDay(): 'morning' | 'afternoon' | 'evening' {
  const hour = new Date().getHours();
  if (hour < 12) return 'morning';
  return hour < 18 ? 'afternoon' : 'evening';
}

/** A card beside the list. */
function SideCard({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <section
      aria-label={title}
      className='flex flex-col gap-3 rounded-xl border bg-card p-4'
    >
      <h2 className='text-sm font-medium'>{title}</h2>
      {children}
    </section>
  );
}

/** The page's rows as runs of one status or one submitter, in the order the server gave them. */
function groupRows(
  rows: readonly PortalTicketSummary[],
  group: 'status' | 'contact',
): readonly {
  readonly key: string;
  readonly rows: readonly PortalTicketSummary[];
}[] {
  const runs: { key: string; rows: PortalTicketSummary[] }[] = [];
  for (const row of rows) {
    const key = group === 'status' ? row.customerStatus : row.contact.name;
    const last = runs.at(-1);
    if (last?.key === key) last.rows.push(row);
    else runs.push({ key, rows: [row] });
  }
  return runs;
}

function ListSkeleton(): ReactElement {
  const { t } = useTranslation();
  return (
    <PageContainer className={cn(PORTAL_PAGE, 'max-w-6xl')}>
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
  const { me, accessEnded, reloadMe } = usePortal();
  const searchRef = useRef<HTMLInputElement>(null);
  const listsPath = useResolvedPath('..', { relative: 'path' }).pathname;
  const { active } = useListLocation();
  const { searchParams, search, inputProps, updateParams, clear } =
    useUrlSearch({
      resetParams: ['page'],
    });
  const statusParam = searchParams.get('status');
  const status =
    statusParam === 'open' ||
    statusParam === 'done' ||
    statusParam === 'all' ||
    isOneOfValues(CUSTOMER_STATUS_ORDER, statusParam)
      ? statusParam
      : undefined;
  // Who submitted a ticket only varies among the company's.
  const group =
    scope === 'company' && searchParams.get('group') === 'contact'
      ? 'contact'
      : 'status';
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
  function clearFilters(): void {
    clear((params) => params.delete('status'));
    searchRef.current?.focus();
  }

  const remote = new URLSearchParams({
    ...(search ? { q: search } : {}),
    scope,
    // Unfinished ones unless asked: finished tickets pile up, and a search looks through them all.
    ...(status || !search ? { status: status ?? 'open' } : {}),
    group,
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
  const rowsFiltered = Boolean(shownQuery.get('q') || status);
  const { reload, revision } = request;
  // Reads again a minute after the last read, so a reply shows up unasked and the list has no Refresh (guideline R4). A
  // read of its own that fails leaves the rows it had, and the next one tries again.
  const [polledRevision, setPolledRevision] = useState<number>();
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setPolledRevision(revision + 1);
      reload();
    }, LIST_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [active, reload, revision]);
  const backgroundFailure =
    polledRevision === revision && request.data !== undefined;
  // Beside the list, and read again with it. If it fails the list stands alone.
  const overview = useListData<{ data: PortalOverview }>(
    `portal/overview?${new URLSearchParams({ scope })}`,
    { active, keepPreviousData: true },
  );
  const { reload: reloadOverview } = overview;
  useEffect(() => {
    if (revision > 0) reloadOverview();
  }, [revision, reloadOverview]);
  const summary = overview.data?.data;
  const error =
    tableState.error ?? (backgroundFailure ? undefined : request.error);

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
  // Whether any are finished says if there are tickets at all.
  const finished = summary
    ? summary.counts.resolved + summary.counts.closed
    : 0;
  const deciding =
    rows === undefined || (total === 0 && !summary && overview.loading);
  const noTicketsAtAll = total === 0 && !rowsFiltered && finished === 0;
  const unfinished = summary
    ? summary.counts.waitingForYou + summary.counts.inProgress
    : undefined;
  // The way back from the finished ones, the same search kept.
  const withoutStatus = new URLSearchParams(location.search);
  withoutStatus.delete('status');
  withoutStatus.delete('page');
  const defaultView = !status && !search;
  const finishedLink =
    defaultView && finished > 0 ? (
      <Link
        to={{
          search: new URLSearchParams({
            ...Object.fromEntries(new URLSearchParams(location.search)),
            status: 'done',
          }).toString(),
        }}
        className='flex items-center justify-center gap-1 rounded-lg border border-dashed p-3 text-sm text-muted-foreground outline-none transition-colors hover:bg-hover hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'
      >
        {t('portal.list.showFinished', { count: finished })}
        <ArrowRightIcon aria-hidden='true' className='size-4' />
      </Link>
    ) : null;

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
  } else if (total === 0 && defaultView) {
    content = (
      <div className='flex flex-col gap-3'>
        <p className='rounded-lg border p-8 text-center text-sm text-muted-foreground'>
          {t('portal.list.noUnfinished')}
        </p>
        {finishedLink}
      </div>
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
        {/* The server keeps a group's rows together, so a group is a run of rows; one may go on over the next page. */}
        <div aria-busy={loading || undefined} className='flex flex-col gap-4'>
          {groupRows(rows ?? [], group).map((rowGroup) => (
            <section
              // By its first row: two people of one name may each lead a run.
              key={rowGroup.rows[0]?.id}
              aria-label={
                group === 'status'
                  ? t(`portal.status.${rowGroup.key as CustomerStatus}`)
                  : rowGroup.key
              }
              className='flex flex-col gap-2'
            >
              {group === 'status' ? (
                <h2 className='flex items-center gap-2 text-sm font-medium'>
                  <span
                    aria-hidden='true'
                    className={cn(
                      'size-2 rounded-full',
                      PORTAL_STATUS_DOT[rowGroup.key as CustomerStatus],
                    )}
                  />
                  {t(`portal.status.${rowGroup.key}`)}
                </h2>
              ) : (
                <h2 className='text-sm font-medium'>{rowGroup.key}</h2>
              )}
              <ul className='flex flex-col divide-y overflow-hidden rounded-lg border bg-card'>
                {rowGroup.rows.map((row) => {
                  return (
                    <li key={row.id}>
                      <Link
                        to={{
                          pathname: encodeURIComponent(row.id),
                          search: location.search,
                        }}
                        className={cn(
                          'flex flex-col gap-1.5 px-5 py-4 outline-none transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset',
                          row.unread && 'shadow-[inset_3px_0_0_var(--primary)]',
                        )}
                      >
                        <span className='flex min-w-0 items-start gap-2'>
                          <span className='shrink-0 text-muted-foreground tabular-nums'>
                            {format.number(row.number)}
                          </span>
                          <span
                            className={cn(
                              // A phone leaves a title little room beside its number and time: two lines there.
                              'line-clamp-2 min-w-0 flex-1 sm:line-clamp-1',
                              row.unread ? 'font-semibold' : 'font-medium',
                            )}
                          >
                            {row.title}
                            {row.unread ? (
                              <span className='sr-only'>
                                {t('portal.list.unread')}
                              </span>
                            ) : null}
                          </span>
                          {/* On the title's first line, whatever its height: the time, then whose it is unless the heading above
                              names them. A phone keeps the avatar alone. */}
                          <span className='flex h-[1lh] shrink-0 items-center gap-1.5'>
                            <RelativeTime
                              at={row.lastActivityAt}
                              full={format.fullDateTime(row.lastActivityAt)}
                              className='text-xs text-muted-foreground'
                            />
                            {group === 'status' ? (
                              <>
                                <InitialAvatar
                                  id={row.contact.name}
                                  name={row.contact.name}
                                  size='sm'
                                  className='ml-1 data-[size=sm]:size-5 [&_[data-slot=avatar-fallback]]:text-[0.625rem]'
                                />
                                <span className='max-w-24 truncate text-xs text-muted-foreground max-sm:sr-only'>
                                  {row.contact.name}
                                </span>
                              </>
                            ) : null}
                          </span>
                        </span>
                        {row.preview ? (
                          <span className='truncate text-sm text-muted-foreground'>
                            {row.preview}
                          </span>
                        ) : null}
                        {/* Under a heading naming the person, the status the headings would otherwise say. */}
                        {group === 'status' ? null : (
                          <span className='flex'>
                            <PortalStatusBadge
                              status={row.customerStatus}
                              size='sm'
                            />
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        <DataTablePagination
          table={table}
          pageSizeOptions={PAGE_SIZES}
          showSelectedCount={false}
          disabled={loading}
        />
        {finishedLink}
      </div>
    );
  }

  const tabClass = cn(
    buttonVariants({ variant: 'ghost', size: 'sm' }),
    'text-muted-foreground aria-[current=page]:bg-tint aria-[current=page]:text-foreground',
  );
  const tabTarget = (tab: PortalScope) => {
    const params = new URLSearchParams(location.search);
    params.delete('page');
    return { pathname: `${listsPath}/${tab}`, search: params.toString() };
  };

  // The filters, a menu in the header, as on the company list (the keyword in its search box at the top). Without a status the
  // list shows every ticket.
  const filterDimensions: FilterDimension[] = [
    {
      key: 'status',
      label: t('portal.list.status.field'),
      options: [
        { value: 'open', label: t('portal.list.status.open') },
        { value: 'done', label: t('portal.list.status.done') },
        { value: 'all', label: t('portal.list.status.all') },
        ...CUSTOMER_STATUS_ORDER.map((value) => ({
          value,
          label: t(`portal.status.${value}`),
        })),
      ],
      value: status ?? null,
      onChange: (value) => changeParams({ status: value }),
    },
  ];

  return (
    <PageContainer className={cn(PORTAL_PAGE, 'max-w-6xl')}>
      {/* The welcome, on the page's corner gradient. */}
      <div className='[&_header]:sm:items-center [&_p]:mt-1'>
        <PageHeader
          title={t(`portal.list.greeting.${partOfDay()}`, {
            name: me?.contact.name ?? '',
          })}
          description={
            // What waits for this person: the company's tickets wait for whoever submitted them.
            scope === 'mine' && summary?.counts.waitingForYou
              ? t('portal.list.waitingCount', {
                  count: summary.counts.waitingForYou,
                })
              : t('portal.list.descriptionNoCompany')
          }
          actions={!deciding && !noTicketsAtAll && !error ? newButton : null}
        />
      </div>
      <div className='grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]'>
        <div className='flex min-w-0 flex-col gap-4'>
          {/* The way to see the tickets, one row: whose on the left, how they are arranged and narrowed on the right. */}
          <div className='flex flex-wrap items-center gap-2 border-b pb-2'>
            {shared ? (
              <nav
                aria-label={t('portal.list.tabs.label')}
                className='flex gap-1'
              >
                {(['mine', 'company'] as const).map((tab) => (
                  <NavLink key={tab} className={tabClass} to={tabTarget(tab)}>
                    {t(`portal.list.tabs.${tab}`)}
                  </NavLink>
                ))}
              </nav>
            ) : null}
            <div className='ml-auto flex flex-wrap items-center justify-end gap-2'>
              {loading && rows !== undefined ? (
                <Spinner className='text-muted-foreground' />
              ) : null}
              {/* A person's own tickets only group by status, so there is nothing to choose. */}
              {scope === 'company' ? (
                <FilterSelect
                  className='w-auto'
                  value={group === 'contact' ? group : undefined}
                  allLabel={t('portal.list.group.status')}
                  groups={[
                    {
                      options: [
                        {
                          value: 'contact',
                          label: t('portal.list.group.contact'),
                        },
                      ],
                    },
                  ]}
                  onChange={(value) => changeParams({ group: value })}
                  aria-label={t('portal.list.group.label')}
                />
              ) : null}
              <FilterSelect
                className='w-auto'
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
              <FilterMenu
                dimensions={filterDimensions}
                keyword={{
                  applied: search,
                  inputProps,
                  onClear: () => clear(),
                  placeholder: t('listToolbar.searchIn.tickets'),
                }}
                onClear={clearFilters}
              />
            </div>
          </div>
          {status === 'done' ? (
            <Link
              to={{ search: withoutStatus.toString() }}
              className='flex w-fit items-center gap-1 text-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'
            >
              <ArrowLeftIcon aria-hidden='true' className='size-4' />
              {unfinished !== undefined
                ? t('portal.list.showUnfinished', { count: unfinished })
                : t('portal.list.showUnfinishedAll')}
            </Link>
          ) : null}
          {content}
        </div>
        {summary ? (
          <aside className='flex min-w-0 flex-col gap-4'>
            <SideCard title={t('portal.list.services.title')}>
              {summary.services.length > 0 ? (
                <ul className='flex flex-col gap-3'>
                  {summary.services.map((service) => (
                    <li
                      key={service.id}
                      className='flex min-w-0 items-center gap-3'
                    >
                      <span className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:size-4.5'>
                        <ShieldCheckIcon aria-hidden='true' />
                      </span>
                      <span className='flex min-w-0 flex-col'>
                        <span className='truncate text-sm font-medium'>
                          {service.name}
                        </span>
                        <span className='flex items-center gap-1.5 text-xs text-muted-foreground'>
                          <span
                            aria-hidden='true'
                            className={cn(
                              'size-1.5 shrink-0 rounded-full',
                              SERVICE_STATUS_DOT[service.status],
                            )}
                          />
                          {t(`companyServices.status.${service.status}`)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className='text-sm text-muted-foreground'>
                  {t('portal.list.services.none')}
                </p>
              )}
            </SideCard>
            <SideCard
              title={
                scope === 'mine'
                  ? t('portal.list.overview')
                  : t('portal.list.overviewAll')
              }
            >
              <ul className='flex flex-col gap-0.5'>
                {(['all', ...CUSTOMER_STATUS_ORDER] as const).map((value) => {
                  const selected = status === value;
                  const target = tabTarget(scope);
                  const params = new URLSearchParams(target.search);
                  // A second click takes the filter off again.
                  if (selected) params.delete('status');
                  else params.set('status', value);
                  return (
                    <li key={value}>
                      <Link
                        to={{ ...target, search: params.toString() }}
                        aria-current={selected ? 'true' : undefined}
                        className={cn(
                          '-mx-2 flex items-center gap-2 rounded-md px-2 py-1 text-sm outline-none transition-colors hover:bg-hover focus-visible:ring-3 focus-visible:ring-ring/50',
                          selected &&
                            'bg-primary/10 font-medium hover:bg-primary/10',
                        )}
                      >
                        {/* All has no colour of its own; its room keeps the labels in line. */}
                        <span
                          aria-hidden='true'
                          className={cn(
                            'size-2 shrink-0 rounded-full',
                            value !== 'all' && PORTAL_STATUS_DOT[value],
                          )}
                        />
                        <span className='min-w-0 flex-1 truncate'>
                          {value === 'all'
                            ? t('portal.list.status.all')
                            : t(`portal.status.${value}`)}
                        </span>
                        <span className='font-medium tabular-nums'>
                          {value === 'all'
                            ? CUSTOMER_STATUS_ORDER.reduce(
                                (sum, item) => sum + summary.counts[item],
                                0,
                              )
                            : summary.counts[value]}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </SideCard>
          </aside>
        ) : null}
      </div>
      {/* The create dialog and a ticket's page open over the list and refresh it through its context. */}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}
