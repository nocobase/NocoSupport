import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnSort } from '@tanstack/react-table';
import {
  AlertTriangleIcon,
  ClockIcon,
  InboxIcon,
  PlusIcon,
  TicketIcon,
  UserIcon,
} from 'lucide-react';
import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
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

import { LoadError } from '../load-error.js';
import { useFocusOnReturn } from '../use-focus-on-return.js';
import { TableSkeleton } from '../skeletons.js';
import type { ListBody, Named } from '../types.js';
import { PRIORITIES } from '../values.js';
import { type TicketColumn, useTicketColumns } from './columns.js';
import {
  CREATED_PRESET_KEYS,
  CREATED_PRESETS,
  createdRange,
} from './created-presets.js';
import { useTicketFormat } from './format.js';
import { useTicketOptions } from './options.js';
import { RefreshButton } from './refresh-button.js';
import { useMoreTickets } from './use-more-tickets.js';
import { TicketPageCover } from './ticket-page-cover.js';
import {
  isOneOfValues,
  QUEUE_SORTS,
  type QueueSort,
  TICKET_SOURCES,
  TICKET_STATES,
  TICKET_VIEWS,
  type TicketsOutletContext,
  type TicketSummary,
  type TicketView,
} from './types.js';

const PAGE_SIZES = [10, 20, 50] as const;
// Every column of the tickets table sorts; the title, company, owner and tags do not: the database does not order
// Chinese by pinyin, and the names live in other tables (design §12, T1.8). Ids are the server's `sort` values.
const SORTABLE = [
  'number',
  'status',
  'priority',
  'slaDueAt',
  'updatedAt',
  'createdAt',
] as const;
const DEFAULT_SORT: ColumnSort = { id: 'updatedAt', desc: true };
const TABLE_OPTIONS = {
  defaultPageSize: 20,
  pageSizeOptions: PAGE_SIZES,
  sortColumns: SORTABLE,
  defaultSorting: [DEFAULT_SORT],
};
/** The list's filters as the URL holds them: what "Clear filters" removes. */
const FILTERS = [
  'status',
  'substatusId',
  'priority',
  'ownerId',
  'companyId',
  'serviceId',
  'tagId',
  'source',
  'created',
] as const;
/** The filters as the list request carries them: what makes a result "filtered". */
const REQUEST_FILTERS = [
  'q',
  'status',
  'substatusId',
  'priority',
  'ownerId',
  'companyId',
  'serviceId',
  'tagId',
  'source',
  'createdFrom',
] as const;
/** The views that choose their own owner, where an owner filter would contradict them (design I-1). */
const OWN_OWNER_VIEWS: readonly TicketView[] = ['mine', 'unassigned'];
/** The views the list itself narrows to unresolved tickets; the server does it for the others (design §3.2). */
const DEFAULT_OPEN_VIEWS: readonly TicketView[] = ['all', 'unassigned'];
/** The views of work still to be done, on the server too, where every status would mean nothing. */
const OPEN_ONLY_VIEWS: readonly TicketView[] = ['warning', 'breached'];
const TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const LIST_REFRESH_MS = 60_000;
// Module constants, so the columns stay memoized and a re-render of the list does not remount its cells.
const COLUMNS: readonly TicketColumn[] = [
  'number',
  'title',
  'status',
  'priority',
  'sla',
  'company',
  'owner',
  'tags',
  'updatedAt',
  'createdAt',
];
const SORTABLE_COLUMNS: readonly TicketColumn[] = [
  'number',
  'status',
  'priority',
  'sla',
  'updatedAt',
  'createdAt',
];

/** What the server knows as `all`, narrowed here to what is still to be done unless it is `everything`. */
const WHOLE_LIST_VIEWS: readonly TicketView[] = ['all', 'everything'];
const EMPTY_ICONS: Record<
  Exclude<TicketView, 'all' | 'everything'>,
  ReactNode
> = {
  mine: <UserIcon />,
  unassigned: <InboxIcon />,
  warning: <ClockIcon />,
  breached: <AlertTriangleIcon />,
};

/**
 * Route `/tickets/:view`: one of the ticket views as a tab, with a filter menu and server paging (design §3.2).
 * The ticket page and the create dialog open over it through its Outlet.
 */
export default function TicketListPage(): ReactElement {
  const { view: viewParam = '' } = useParams();
  const { active } = useListLocation();
  if (!isOneOfValues(TICKET_VIEWS, viewParam)) {
    // An unknown view goes to All, unless a ticket is open over it: then it reads as All without leaving the ticket.
    if (active) return <UnknownView />;
    return <TicketList view='all' />;
  }
  return <TicketList view={viewParam} />;
}

function UnknownView(): ReactElement {
  const location = useLocation();
  return (
    <Navigate
      replace
      relative='path'
      to={{ pathname: '../all', search: location.search }}
    />
  );
}

function TicketList({ view }: { readonly view: TicketView }): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const format = useTicketFormat();
  const { session } = useAuthentication();
  // Focus falls back to the current view's tab: the list has no search box (A6).
  const viewsRef = useRef<HTMLElement>(null);
  const listsPath = useResolvedPath('..', { relative: 'path' }).pathname;
  const { active } = useListLocation();

  const createPermission = useCan({
    resource: { type: 'composite', id: 'support.tickets' },
    action: 'create',
  });
  const canCreate = createPermission.can;

  const { searchParams, search, inputProps, updateParams, clear } =
    useUrlSearch({
      resetParams: ['page'],
    });
  const read = (name: string) => searchParams.get(name) || undefined;
  const statusParam = read('status');
  // `all` asks for every status; without a choice these views show what is still to be done (`DEFAULT_OPEN_VIEWS`).
  const status =
    statusParam === 'all' || isOneOfValues(TICKET_STATES, statusParam)
      ? statusParam
      : undefined;
  const chosenState = status === 'all' ? undefined : status;
  const requestStatus =
    chosenState ??
    (status !== 'all' && DEFAULT_OPEN_VIEWS.includes(view)
      ? 'open'
      : undefined);
  const substatusId = chosenState ? read('substatusId') : undefined;
  const priorityParam = read('priority');
  const priority = isOneOfValues(PRIORITIES, priorityParam)
    ? priorityParam
    : undefined;
  const ownFilter = !OWN_OWNER_VIEWS.includes(view);
  const ownerId = ownFilter ? read('ownerId') : undefined;
  const companyId = read('companyId');
  const serviceId = read('serviceId');
  const tagId = read('tagId');
  const sourceParam = read('source');
  const source = isOneOfValues(TICKET_SOURCES, sourceParam)
    ? sourceParam
    : undefined;
  // A preset, not dates: the range is worked out on every request, so "last 7 days" stays relative.
  const createdParam = read('created');
  const created = isOneOfValues(CREATED_PRESETS, createdParam)
    ? createdParam
    : undefined;
  const { paginationState, sortingState } = readTableUrlState(
    searchParams,
    TABLE_OPTIONS,
  );
  const sort = sortingState[0] ?? DEFAULT_SORT;

  function changeParams(values: Record<string, string | null>): void {
    updateParams((params) => {
      for (const [name, value] of Object.entries(values)) {
        if (value) params.set(name, value);
        else params.delete(name);
      }
      params.delete('page');
    });
  }

  const focusView = useCallback(
    () =>
      viewsRef.current
        ?.querySelector<HTMLElement>('[aria-current="page"]')
        ?.focus(),
    [],
  );
  function clearFilters(): void {
    clear((params) => {
      for (const name of FILTERS) params.delete(name);
    });
    focusView();
  }

  const remote = new URLSearchParams({
    ...(search ? { q: search } : {}),
    view: WHOLE_LIST_VIEWS.includes(view) ? 'all' : view,
    ...(requestStatus ? { status: requestStatus } : {}),
    // Mine leaves done tickets out unless told otherwise.
    ...(view === 'mine' && status === 'all' ? { includeDone: 'true' } : {}),
    ...(substatusId ? { substatusId } : {}),
    ...(priority ? { priority } : {}),
    ...(ownerId ? { ownerId } : {}),
    ...(companyId ? { companyId } : {}),
    ...(serviceId ? { serviceId } : {}),
    ...(tagId ? { tagId } : {}),
    ...(source ? { source } : {}),
    ...(created ? { ...createdRange(created), timezone: TIMEZONE } : {}),
    sort: sort.id,
    order: sort.desc ? 'desc' : 'asc',
  });
  const listQuery = remote.toString();
  remote.set('page', String(paginationState.pageIndex + 1));
  remote.set('pageSize', String(paginationState.pageSize));
  // Read under a ticket's page too, which lists these rows beside the ticket: opened by a link, it has them as well.
  const request = useListData<ListBody<TicketSummary>>(`tickets?${remote}`, {
    keepPreviousData: true,
  });
  const tableState = useTableUrlState({
    ...TABLE_OPTIONS,
    active,
    revision: request.revision,
    rowCount:
      !request.loading && !request.error ? request.data?.meta.total : undefined,
  });
  const { reload, revision } = request;
  const loading = request.loading && active;
  // Reads again a minute after the last read, so others' tickets show up unasked; not while nobody is looking. A read of
  // its own that fails leaves the rows it had rather than an error nobody asked for, and the next one tries again.
  const [polledRevision, setPolledRevision] = useState<number>();
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setPolledRevision(revision + 1);
      reload();
    }, LIST_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [reload, revision]);
  const backgroundFailure =
    polledRevision === revision && request.data !== undefined;
  const error =
    tableState.error ?? (backgroundFailure ? undefined : request.error);
  const rows = request.data?.data;
  const total = request.data?.meta.total;
  const shownQuery = new URLSearchParams(request.path.split('?')[1]);
  const shownView = shownQuery.get('view');
  // The default `status=open` is not a filter the person chose.
  const rowsFiltered = REQUEST_FILTERS.some((name) =>
    name === 'status'
      ? shownQuery.get(name) !== null && shownQuery.get(name) !== 'open'
      : shownQuery.get(name),
  );
  const onlyOpenShown = shownQuery.get('status') === 'open';

  const ticketOptions = useTicketOptions();
  const services = useListData<{ data: (Named & { enabled: boolean })[] }>(
    'ticketOptions/services',
  );

  // The owners and companies the menu offers: the first page of each, narrowed on the server by the search box at
  // the top of their values, a moment after typing stops.
  const [ownerQuery, setOwnerQuery] = useState('');
  const [companyQuery, setCompanyQuery] = useState('');
  const ownerSearch = useDebounced(ownerQuery.trim());
  const companySearch = useDebounced(companyQuery.trim());
  const ownerOptions = useListData<{ data: Named[] }>(
    ownerSearch
      ? `supportAssignees?${new URLSearchParams({ q: ownerSearch })}`
      : 'supportAssignees',
    { active: ownFilter, keepPreviousData: true },
  );
  const companyOptions = useListData<{ data: Named[] }>(
    `ticketOptions/companies?${new URLSearchParams({
      includeInactive: 'true',
      ...(companySearch ? { q: companySearch } : {}),
    })}`,
    { keepPreviousData: true },
  );

  // A filter restored from the URL (a reload, Back, a shared link) is named from its own source when neither the
  // options nor the rows include it (guideline T1.2): the people list, the company itself, the tags the rows carry.
  const ownerNamed = (id: string) =>
    ownerOptions.data?.data.find((person) => person.id === id)?.name ??
    rows?.find((row) => row.ownerId === id)?.owner?.name;
  const companyNamed = (id: string) =>
    companyOptions.data?.data.find((company) => company.id === id)?.name ??
    rows?.find((row) => row.company?.id === id)?.company?.name;
  const people = useListData<{ data: Named[] }>('supportAssignees?limit=500', {
    active: Boolean(
      ownerId &&
      ownerId !== 'none' &&
      !ownerOptions.loading &&
      !ownerNamed(ownerId),
    ),
  });
  const companyRecord = useListData<{ data: Named }>(
    `companies/${encodeURIComponent(companyId ?? '')}`,
    {
      active: Boolean(
        companyId && !companyOptions.loading && !companyNamed(companyId),
      ),
    },
  );
  const unknown = t('tickets.filters.unknown');
  const ownerLabel = !ownerId
    ? undefined
    : ownerId === 'none'
      ? t('tickets.views.unassigned')
      : (ownerNamed(ownerId) ??
        people.data?.data.find((person) => person.id === ownerId)?.name ??
        (people.data || people.error ? unknown : undefined));
  const companyLabel = companyId
    ? (companyNamed(companyId) ??
      (companyRecord.data?.data.id === companyId
        ? companyRecord.data.data.name
        : undefined) ??
      (companyRecord.data || companyRecord.error ? unknown : undefined))
    : undefined;
  const tagLabel =
    tagId && rows
      ? (rows.flatMap((row) => row.tags).find((tag) => tag.id === tagId)
          ?.name ?? (ticketOptions.options ? unknown : undefined))
      : undefined;

  // The rows on screen go to the ticket page too, which lists them beside the ticket, with those after them on demand.
  const { rows: queue, more: queueMore } = useMoreTickets({
    query: active ? null : listQuery,
    rows,
    page: paginationState.pageIndex + 1,
    pageSize: paginationState.pageSize,
    total,
    revision,
  });
  // Back from a ticket's page: focus its row again, or the current view's tab when the row is gone (A6).
  useFocusOnReturn(!active, focusView);

  // After "Retry", focus goes back to the current view's tab once the list has answered (A6).
  const focusAfterReloadRef = useRef(false);
  useEffect(() => {
    if (loading || !focusAfterReloadRef.current) return;
    focusAfterReloadRef.current = false;
    focusView();
  }, [loading, focusView]);

  // The tab links keep the filters and the sorting, never the page; the views that pick the owner drop its filter.
  const tabTarget = (tab: TicketView) => {
    const params = new URLSearchParams(location.search);
    params.delete('page');
    if (OWN_OWNER_VIEWS.includes(tab)) params.delete('ownerId');
    return { pathname: `${listsPath}/${tab}`, search: params.toString() };
  };

  const createButton = (
    <Button
      render={<Link to={{ pathname: 'new', search: location.search }} />}
      nativeButton={false}
    >
      <PlusIcon data-icon='inline-start' />
      {t('tickets.create.action')}
    </Button>
  );

  // Only All without any filter is an empty list; another empty view is a view with nothing in it (L7).
  const emptyList =
    rows !== undefined &&
    !error &&
    total === 0 &&
    !rowsFiltered &&
    shownView === 'all';

  const substatusOptions = (() => {
    const options = ticketOptions.options?.substatuses;
    if (!options || !chosenState) return [];
    const states = [chosenState];
    return states.flatMap((state) =>
      options[state].map((item) => ({
        value: item.id,
        label: format.substatusName(item),
      })),
    );
  })();

  // The filters, a menu in the header, as on the company and contact lists (the keyword in its search box at the top).
  const filterDimensions: FilterDimension[] = [
    {
      key: 'status',
      label: t('tickets.fields.status'),
      options: [
        // On Every ticket that is what no choice already means.
        ...(OPEN_ONLY_VIEWS.includes(view) || view === 'everything'
          ? []
          : [{ value: 'all', label: t('tickets.filters.allStatuses') }]),
        ...TICKET_STATES.map((value) => ({
          value,
          label: t(`tickets.status.${value}`),
        })),
      ],
      value: status ?? null,
      onChange: (value) => changeParams({ status: value, substatusId: null }),
    },
    // The sub-statuses belong to the chosen status, so they are offered once a status is.
    ...(chosenState
      ? [
          {
            key: 'substatusId',
            label: t('tickets.fields.substatus'),
            options: substatusOptions,
            value: substatusId ?? null,
            valueLabel:
              substatusId && ticketOptions.options ? unknown : undefined,
            onChange: (value: string | null) =>
              changeParams({ substatusId: value }),
          },
        ]
      : []),
    {
      key: 'priority',
      label: t('tickets.fields.priority'),
      options: PRIORITIES.map((value) => ({
        value,
        label: t(`services.priority.${value}`),
      })),
      value: priority ?? null,
      onChange: (value) => changeParams({ priority: value }),
    },
    // The views that choose their own owner offer no owner filter (design I-1).
    ...(ownFilter
      ? [
          {
            key: 'ownerId',
            label: t('tickets.fields.owner'),
            options: (ownerOptions.data?.data ?? []).map((person) => ({
              value: person.id,
              label: person.name,
            })),
            value: ownerId ?? null,
            valueLabel: ownerLabel,
            onChange: (value: string | null) =>
              changeParams({ ownerId: value }),
            search: {
              value: ownerQuery,
              onChange: setOwnerQuery,
              placeholder: t('tickets.filters.searchOwner'),
            },
          },
        ]
      : []),
    {
      key: 'companyId',
      label: t('tickets.fields.company'),
      options: (companyOptions.data?.data ?? []).map((company) => ({
        value: company.id,
        label: company.name,
      })),
      value: companyId ?? null,
      valueLabel: companyLabel,
      onChange: (value) => changeParams({ companyId: value }),
      search: {
        value: companyQuery,
        onChange: setCompanyQuery,
        placeholder: t('tickets.filters.searchCompany'),
      },
    },
    {
      key: 'serviceId',
      label: t('tickets.fields.service'),
      options: (services.data?.data ?? []).map((item) => ({
        value: item.id,
        label: item.name,
      })),
      value: serviceId ?? null,
      valueLabel: serviceId && services.data ? unknown : undefined,
      onChange: (value) => changeParams({ serviceId: value }),
    },
    {
      key: 'tagId',
      label: t('tickets.fields.tags'),
      options: (ticketOptions.options?.tags ?? []).map((item) => ({
        value: item.id,
        label: item.name,
      })),
      value: tagId ?? null,
      valueLabel: tagLabel,
      onChange: (value) => changeParams({ tagId: value }),
    },
    {
      key: 'source',
      label: t('tickets.fields.source'),
      options: TICKET_SOURCES.map((value) => ({
        value,
        label: t(`tickets.source.${value}`),
      })),
      value: source ?? null,
      onChange: (value) => changeParams({ source: value }),
    },
    {
      key: 'created',
      label: t('tickets.fields.createdAt'),
      options: CREATED_PRESETS.map((value) => ({
        value,
        label: t(
          `tickets.filters.createdPresets.${CREATED_PRESET_KEYS[value]}`,
        ),
      })),
      value: created ?? null,
      onChange: (value) => changeParams({ created: value }),
    },
  ];

  const keyword = {
    applied: search,
    inputProps,
    onClear: () => clear(),
    placeholder: t('listToolbar.searchIn.tickets'),
  };
  const outletContext: TicketsOutletContext = {
    reload,
    queue,
    queueMore,
    queueTools: {
      view,
      total,
      viewTarget: tabTarget,
      dimensions: filterDimensions,
      keyword,
      onClearFilters: clearFilters,
      sort: `${sort.id}:${sort.desc ? 'desc' : 'asc'}`,
      onSort: (next: QueueSort) => {
        const [id = '', order = ''] = next.split(':');
        // The default is no parameter at all, as the table's own reset leaves it.
        changeParams(
          next === QUEUE_SORTS[0]
            ? { sort: null, order: null }
            : { sort: id, order },
        );
      },
    },
  };

  const columns = useTicketColumns({
    columns: COLUMNS,
    sortable: SORTABLE_COLUMNS,
    userId: session?.user.id,
  });

  let content: ReactElement;
  if (error) {
    content = (
      <LoadError
        error={error}
        onRetry={() => {
          focusAfterReloadRef.current = true;
          reload();
        }}
      />
    );
  } else if (rows === undefined) {
    content = <TableSkeleton />;
  } else if (emptyList) {
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <TicketIcon />
          </EmptyMedia>
          <EmptyTitle>
            {t(onlyOpenShown ? 'tickets.empty.noOpen' : 'tickets.empty.title')}
          </EmptyTitle>
          <EmptyDescription>
            {canCreate
              ? t('tickets.empty.description')
              : t('support.noCreatePermission')}
          </EmptyDescription>
        </EmptyHeader>
        {/* While the list is empty the primary action is only here (guideline L7). */}
        {canCreate || onlyOpenShown ? (
          <EmptyContent>
            <div className='flex flex-wrap justify-center gap-2'>
              {canCreate ? createButton : null}
              {onlyOpenShown ? (
                <Button
                  variant='outline'
                  onClick={() =>
                    changeParams({ status: 'all', substatusId: null })
                  }
                >
                  {t('tickets.filters.allStatuses')}
                </Button>
              ) : null}
            </div>
          </EmptyContent>
        ) : null}
      </Empty>
    );
  } else if (
    total === 0 &&
    !rowsFiltered &&
    shownView !== null &&
    shownView !== 'all' &&
    isOneOfValues(TICKET_VIEWS, shownView)
  ) {
    const tab = shownView as Exclude<TicketView, 'all' | 'everything'>;
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>{EMPTY_ICONS[tab]}</EmptyMedia>
          <EmptyTitle>{t(`tickets.empty.${tab}.title`)}</EmptyTitle>
          <EmptyDescription>
            {t(`tickets.empty.${tab}.description`)}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  } else {
    content = (
      <DataTable
        columns={columns}
        data={rows}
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
        // A filtered list that came back empty: the standard "no results" line, with Clear beside the list.
        listState={rowsFiltered && rows.length === 0 ? 'no-results' : undefined}
        onClearFilters={clearFilters}
      />
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('tickets.title')}
        actions={
          <>
            {loading && rows !== undefined ? (
              <Spinner className='text-muted-foreground' />
            ) : null}
            {/* The filters, then the primary action and Refresh on the right. */}
            <FilterMenu
              dimensions={filterDimensions}
              // Over a ticket the queue beside it has the box, and `/` opens that one.
              keyword={active ? keyword : undefined}
              onClear={clearFilters}
            />
            {/* Decided from loaded data: none while loading, none while the empty state carries it (L7). */}
            {canCreate && rows !== undefined && !error && !emptyList
              ? createButton
              : null}
            <RefreshButton loading={loading} onRefresh={reload} />
          </>
        }
      />
      <nav
        ref={viewsRef}
        aria-label={t('tickets.views.label')}
        className='flex flex-wrap gap-1 border-b pb-2'
      >
        {TICKET_VIEWS.map((tab) => (
          <NavLink
            key={tab}
            className={cn(
              buttonVariants({ variant: 'ghost', size: 'sm' }),
              'text-muted-foreground aria-[current=page]:bg-tint aria-[current=page]:text-foreground',
            )}
            to={tabTarget(tab)}
          >
            {t(`tickets.views.${tab}`)}
          </NavLink>
        ))}
      </nav>
      {content}
      <TicketPageCover />
      {/* The create dialog and the ticket page render here and refresh the list through its context. */}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}

/** `value` once it has stayed the same for a moment: a search box's text, sent when typing stops. */
function useDebounced(value: string, delay = 250): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
