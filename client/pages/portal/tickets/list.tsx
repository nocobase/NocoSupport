import { useToaster } from '@nocobase/app-client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import {
  ArrowDownUpIcon,
  ChevronDownIcon,
  InboxIcon,
  TicketPlusIcon,
  SearchIcon,
  ShieldCheckIcon,
  TicketIcon,
} from 'lucide-react';
import {
  type ReactElement,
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
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#components/ui/input-group';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import { tabLinkClassName } from '#components/tab-link';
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
import { InitialAvatar } from '../../support/initial-avatar.js';
import { PortalStatusBadge, PortalStatusIcon } from '../../support/badges.js';
import { useTicketFormat } from '../../support/tickets/format.js';
import { fromDateOnly } from '../../support/values.js';
import { RelativeTime } from '../../support/relative-time.js';
import { isOneOfValues } from '../../support/tickets/types.js';
import type { ListBody } from '../../support/types.js';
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
import { SubmitterFilter } from './submitter-filter.js';

const LIST_REFRESH_MS = 60_000;
const CUSTOMER_STATUS_ORDER = [
  'waitingForYou',
  'inProgress',
  'resolved',
  'closed',
] as const satisfies readonly CustomerStatus[];
/** A status's mark, beside its heading and its count, in the colour its badge has elsewhere. */
const PORTAL_STATUS_MARK_TONE: Readonly<Record<CustomerStatus, string>> = {
  waitingForYou: 'text-(--status-warning)',
  inProgress: 'text-primary',
  resolved: 'text-(--status-success)',
  closed: 'text-muted-foreground',
};

function StatusMark({
  status,
}: {
  readonly status: CustomerStatus;
}): ReactElement {
  return (
    <PortalStatusIcon
      status={status}
      className={cn('size-4 shrink-0', PORTAL_STATUS_MARK_TONE[status])}
    />
  );
}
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
      <PageContainer className={PORTAL_PAGE}>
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

function ListSkeleton(): ReactElement {
  const { t } = useTranslation();
  return (
    <PageContainer className={PORTAL_PAGE}>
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

function usePortalQuery(scope: PortalScope) {
  const searchRef = useRef<HTMLInputElement>(null);
  const { searchParams, search, inputProps, updateParams, clear } =
    useUrlSearch({
      resetParams: ['page'],
    });
  const statusParam = searchParams.get('status');
  const status = isOneOfValues(CUSTOMER_STATUS_ORDER, statusParam)
    ? statusParam
    : undefined;
  // Who submitted a ticket only varies among the company's.
  const contactId =
    scope === 'company'
      ? (searchParams.get('contact') ?? undefined)
      : undefined;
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
    clear((params) => {
      params.delete('status');
      params.delete('contact');
    });
    searchRef.current?.focus();
  }

  const remote = new URLSearchParams({
    ...(search ? { q: search } : {}),
    scope,
    ...(status ? { status } : {}),
    ...(contactId ? { contactId } : {}),
    group: 'status',
    page: String(paginationState.pageIndex + 1),
    pageSize: String(paginationState.pageSize),
    sort: sort ?? 'lastActivityAt',
    order: 'desc',
  });

  return {
    status,
    contactId,
    sort,
    searchRef,
    inputProps,
    changeParams,
    clearFilters,
    remote,
  };
}

function usePortalRows(
  scope: PortalScope,
  active: boolean,
  { remote, status, contactId }: ReturnType<typeof usePortalQuery>,
) {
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
  const rowsFiltered = Boolean(shownQuery.get('q') || status || contactId);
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
    `portal/overview?${new URLSearchParams({
      scope,
      ...(contactId ? { contactId } : {}),
    })}`,
    { active, keepPreviousData: true },
  );
  const { reload: reloadOverview } = overview;
  useEffect(() => {
    if (revision > 0) reloadOverview();
  }, [revision, reloadOverview]);
  const summary = overview.data?.data;
  const error =
    tableState.error ?? (backgroundFailure ? undefined : request.error);

  return {
    rows,
    total,
    loading,
    rowsFiltered,
    reload,
    summary,
    error,
    tableState,
  };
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
  const { locale } = useLocale();
  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }),
    [locale],
  );
  const formatDay = (value: string): string => {
    const date = fromDateOnly(value);
    return date ? dateFormat.format(date) : value;
  };
  const { me, accessEnded, reloadMe } = usePortal();

  const listsPath = useResolvedPath('..', { relative: 'path' }).pathname;
  const { active } = useListLocation();

  const query = usePortalQuery(scope);
  const {
    status,
    contactId,
    sort,
    searchRef,
    inputProps,
    changeParams,
    clearFilters,
  } = query;
  const {
    rows,
    total,
    loading,
    rowsFiltered,
    reload,
    summary,
    error,
    tableState,
  } = usePortalRows(scope, active, query);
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
      <TicketPlusIcon data-icon='inline-start' />
      {t('portal.list.new')}
    </Button>
  );
  const deciding = rows === undefined;
  const noTicketsAtAll = total === 0 && !rowsFiltered;

  function renderContent() {
    if (error && !isSharingOff(error) && !isAccessDenied(error)) {
      return <PortalLoadError error={error} onRetry={reload} />;
    } else if (deciding) {
      return (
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
      return (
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
    } else if (total === 0) {
      return (
        <div className='flex flex-col items-center gap-2 rounded-lg border p-8 text-sm text-muted-foreground'>
          <span>{t('portal.list.noResults')}</span>
          <Button variant='link' size='sm' onClick={clearFilters}>
            {t('portal.list.clear')}
          </Button>
        </div>
      );
    } else {
      return (
        <div className='flex flex-col gap-3'>
          {/* In the order the server keeps across pages: what waits for the customer, what is under way, what has ended. */}
          <ul
            aria-busy={loading || undefined}
            className='flex flex-col divide-y overflow-hidden rounded-lg border bg-card'
          >
            {(rows ?? []).map((row) => {
              return (
                <li key={row.id}>
                  {/* ui-component-exception: An unread ticket is marked by a 3px bar of the primary colour inside its left edge, drawn as an inset shadow so the row's padding and rounded corners stay; the shadow scale has no inset bar. */}
                  <Link
                    to={{
                      pathname: encodeURIComponent(row.id),
                      search: location.search,
                    }}
                    className={cn(
                      'flex flex-col gap-1.5 px-5 py-4 outline-none transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset',
                      // What the customer has to act on stands out from the rest of the list.
                      row.customerStatus === 'waitingForYou' &&
                        'bg-(--status-warning-background)/60 hover:bg-(--status-warning-background) focus-visible:bg-(--status-warning-background)',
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
                      {/* On the title's first line, whatever its height: the time, then whose it is. A phone keeps the avatar alone. */}
                      <span className='flex h-[1lh] shrink-0 items-center gap-1.5'>
                        <RelativeTime
                          at={row.lastActivityAt}
                          full={format.fullDateTime(row.lastActivityAt)}
                          className='text-xs text-muted-foreground'
                        />
                        <InitialAvatar
                          id={row.contact.name}
                          name={row.contact.name}
                          size='sm'
                          className='ml-1 data-[size=sm]:size-5'
                        />
                        <span className='max-w-24 truncate text-xs text-muted-foreground max-sm:sr-only'>
                          {row.contact.name}
                        </span>
                      </span>
                    </span>
                    <span className='flex min-w-0 items-center gap-2'>
                      <span className='flex shrink-0'>
                        <PortalStatusBadge
                          status={row.customerStatus}
                          size='sm'
                        />
                      </span>
                      {row.preview ? (
                        <span className='truncate text-sm text-muted-foreground'>
                          {row.preview}
                        </span>
                      ) : null}
                    </span>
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
  }

  const tabClass = tabLinkClassName();
  const tabTarget = (tab: PortalScope) => {
    const params = new URLSearchParams(location.search);
    params.delete('page');
    if (tab !== scope) params.delete('contact');
    return { pathname: `${listsPath}/${tab}`, search: params.toString() };
  };

  function renderOverview() {
    if (!summary) return null;
    return (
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
                      {t(`companyServices.status.${service.status}`)}
                      <span aria-hidden='true'>·</span>
                      {service.status === 'notStarted'
                        ? t('portal.list.services.from', {
                            date: formatDay(service.startDate),
                          })
                        : t('portal.list.services.until', {
                            date: formatDay(service.endDate),
                          })}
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
              const selected = value === 'all' ? !status : status === value;
              const target = tabTarget(scope);
              const params = new URLSearchParams(target.search);
              // All is the list unfiltered, and a second click takes a status off again.
              if (selected || value === 'all') params.delete('status');
              else params.set('status', value);
              return (
                <li key={value}>
                  <Link
                    to={{ ...target, search: params.toString() }}
                    aria-current={selected ? 'true' : undefined}
                    className={cn(
                      '-mx-2 flex items-center gap-2 rounded-md px-2 py-1 text-sm outline-none transition-colors hover:bg-tint focus-visible:ring-3 focus-visible:ring-ring/50',
                      selected && 'bg-tint font-medium',
                    )}
                  >
                    {value === 'all' ? (
                      <InboxIcon
                        aria-hidden='true'
                        className='size-4 shrink-0 text-muted-foreground'
                      />
                    ) : (
                      <StatusMark status={value} />
                    )}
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
        {/* One's own are all one's own, so there is nobody to choose. */}
        {scope === 'company' ? (
          <SideCard title={t('portal.list.submitter.label')}>
            <SubmitterFilter
              submitters={summary.submitters}
              value={contactId}
              linkTo={(contact) => {
                const target = tabTarget(scope);
                const params = new URLSearchParams(target.search);
                if (contact) params.set('contact', contact);
                else params.delete('contact');
                return { ...target, search: params.toString() };
              }}
            />
          </SideCard>
        ) : null}
      </aside>
    );
  }
  return (
    <PageContainer className={PORTAL_PAGE}>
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
              {/* Statuses are chosen on the card beside the list, so a search is all the narrowing left here. */}
              <InputGroup className='w-full bg-card sm:w-56'>
                <InputGroupAddon>
                  <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput
                  ref={searchRef}
                  {...inputProps}
                  placeholder={t('listToolbar.searchIn.tickets')}
                  aria-label={t('listToolbar.searchIn.tickets')}
                />
              </InputGroup>
              {/* As the staff's lists have it: the arrows say it orders the list, whichever order is on it. */}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant='ghost'
                      aria-label={t('portal.list.sort.label')}
                      className='aria-expanded:bg-tint'
                    />
                  }
                >
                  <ArrowDownUpIcon data-icon='inline-start' />
                  {sort === 'createdAt'
                    ? t('portal.list.sort.created')
                    : t('portal.list.sort.activity')}
                  <ChevronDownIcon data-icon='inline-end' />
                </DropdownMenuTrigger>
                <DropdownMenuContent align='end' className='w-auto min-w-32'>
                  <DropdownMenuRadioGroup
                    value={sort ?? 'lastActivityAt'}
                    onValueChange={(value: string) =>
                      changeParams(
                        value === 'createdAt'
                          ? { sort: 'createdAt', order: 'desc' }
                          : { sort: null, order: null },
                      )
                    }
                  >
                    <DropdownMenuRadioItem value='lastActivityAt' closeOnClick>
                      {t('portal.list.sort.activity')}
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value='createdAt' closeOnClick>
                      {t('portal.list.sort.created')}
                    </DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          {renderContent()}
        </div>
        {renderOverview()}
      </div>
      {/* The create dialog and a ticket's page open over the list and refresh it through its context. */}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}
