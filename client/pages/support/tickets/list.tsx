import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import type { ColumnSort } from '@tanstack/react-table';
import { enUS, zhCN } from 'date-fns/locale';
import {
  AlertTriangleIcon,
  ClockIcon,
  InboxIcon,
  ListFilterIcon,
  PlusIcon,
  SearchIcon,
  TicketIcon,
  UserIcon,
  XIcon,
} from 'lucide-react';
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
import {
  DateRangePicker,
  type DateRangeValue,
} from '#components/date-range-picker';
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
import { Field, FieldGroup, FieldLabel } from '#components/ui/field';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#components/ui/input-group';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#components/ui/popover';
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
import { RemotePicker } from '../remote-picker.js';
import { TableSkeleton } from '../skeletons.js';
import type { ListBody, Named } from '../types.js';
import { fromDateOnly, PRIORITIES, toDateOnly } from '../values.js';
import { type TicketColumn, useTicketColumns } from './columns.js';
import { FilterSelect } from './filter-select.js';
import { useTicketFormat } from './format.js';
import { useTicketOptions } from './options.js';
import { RefreshButton } from './refresh-button.js';
import {
  isOneOfValues,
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
/** The list's own filters: what "Clear filters" removes and what makes a result "filtered". */
const FILTERS = [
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
  'createdTo',
] as const;
/** The views that choose their own owner, where an owner filter would contradict them (design I-1). */
const OWN_OWNER_VIEWS: readonly TicketView[] = ['mine', 'unassigned'];
const TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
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

const EMPTY_ICONS: Record<Exclude<TicketView, 'all'>, ReactNode> = {
  mine: <UserIcon />,
  unassigned: <InboxIcon />,
  warning: <ClockIcon />,
  breached: <AlertTriangleIcon />,
};

/**
 * Route `/tickets/:view`: one of the ticket views as a tab, with search, filters and server paging (design §3.2).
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
  const { locale } = useLocale();
  const location = useLocation();
  const format = useTicketFormat();
  const { session } = useAuthentication();
  const searchRef = useRef<HTMLInputElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const listsPath = useResolvedPath('..', { relative: 'path' }).pathname;
  const { active } = useListLocation();
  const dateLocale = locale.startsWith('zh') ? zhCN : enUS;

  const createPermission = useCan({
    resource: { type: 'composite', id: 'support.tickets' },
    action: 'create',
  });
  const canCreate = createPermission.can;

  const { searchParams, search, text, inputProps, updateParams, clear } =
    useUrlSearch({ resetParams: ['page'] });
  const read = (name: string) => searchParams.get(name) || undefined;
  const statusParam = read('status');
  const status =
    statusParam === 'open' || isOneOfValues(TICKET_STATES, statusParam)
      ? statusParam
      : undefined;
  const substatusId = status ? read('substatusId') : undefined;
  const priorityParam = read('priority');
  const priority = isOneOfValues(PRIORITIES, priorityParam)
    ? priorityParam
    : undefined;
  const ownerId = OWN_OWNER_VIEWS.includes(view) ? undefined : read('ownerId');
  const companyId = read('companyId');
  const serviceId = read('serviceId');
  const tagId = read('tagId');
  const sourceParam = read('source');
  const source = isOneOfValues(TICKET_SOURCES, sourceParam)
    ? sourceParam
    : undefined;
  const createdFrom = read('createdFrom');
  const createdTo = read('createdTo');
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

  const [pickedOwner, setPickedOwner] = useState<Named | null>(null);
  const [pickedCompany, setPickedCompany] = useState<Named | null>(null);

  const hasFilters =
    text.trim() !== '' ||
    Boolean(
      status ||
      priority ||
      ownerId ||
      companyId ||
      serviceId ||
      tagId ||
      source ||
      createdFrom ||
      createdTo,
    );
  // The filter toggle: in the header before the create button; the panel, with the search first, under it.
  const toolbar = useListToolbar({
    searchRef,
    activeCount: [
      search,
      status,
      substatusId,
      priority,
      ownerId,
      companyId,
      serviceId,
      tagId,
      source,
      createdFrom || createdTo,
    ].filter(Boolean).length,
    toggleRef: toggleRef,
  });
  function clearFilters(): void {
    clear((params) => {
      for (const name of FILTERS) params.delete(name);
    });
    setPickedOwner(null);
    setPickedCompany(null);
    searchRef.current?.focus();
  }

  const remote = new URLSearchParams({
    view,
    ...(search ? { q: search } : {}),
    ...(status ? { status } : {}),
    ...(substatusId ? { substatusId } : {}),
    ...(priority ? { priority } : {}),
    ...(ownerId ? { ownerId } : {}),
    ...(companyId ? { companyId } : {}),
    ...(serviceId ? { serviceId } : {}),
    ...(tagId ? { tagId } : {}),
    ...(source ? { source } : {}),
    ...(createdFrom ? { createdFrom, timezone: TIMEZONE } : {}),
    ...(createdTo ? { createdTo, timezone: TIMEZONE } : {}),
    page: String(paginationState.pageIndex + 1),
    pageSize: String(paginationState.pageSize),
    sort: sort.id,
    order: sort.desc ? 'desc' : 'asc',
  });
  const request = useListData<ListBody<TicketSummary>>(`tickets?${remote}`, {
    active,
    keepPreviousData: true,
  });
  const tableState = useTableUrlState({
    ...TABLE_OPTIONS,
    active,
    revision: request.revision,
    rowCount:
      !request.loading && !request.error ? request.data?.meta.total : undefined,
  });
  const { reload } = request;
  const loading = request.loading && active;
  const error = tableState.error ?? request.error;
  const rows = request.data?.data;
  const total = request.data?.meta.total;
  const shownQuery = new URLSearchParams(request.path.split('?')[1]);
  const shownView = shownQuery.get('view');
  const rowsFiltered = FILTERS.some((name) => shownQuery.get(name));

  const ticketOptions = useTicketOptions();
  const services = useListData<{ data: (Named & { enabled: boolean })[] }>(
    'ticketOptions/services',
  );

  // A filter restored from the URL (a reload, Back, a shared link) is named from its own source, not from the rows,
  // which may not include it (guideline T1.2): the people list, the company itself, the tags the rows carry.
  const people = useListData<{ data: Named[] }>('supportAssignees?limit=500', {
    active: Boolean(
      ownerId && ownerId !== 'none' && pickedOwner?.id !== ownerId,
    ),
  });
  const companyRecord = useListData<{ data: Named }>(
    `companies/${encodeURIComponent(companyId ?? '')}`,
    { active: Boolean(companyId && pickedCompany?.id !== companyId) },
  );
  const unknown = t('tickets.filters.unknown');
  const nameOf = (
    id: string,
    ...sources: (Named | null | undefined)[]
  ): Named => ({
    id,
    name: sources.find((item) => item?.id === id && item.name)?.name ?? unknown,
  });
  const selectedOwner: Named | null =
    ownerId && ownerId !== 'none'
      ? nameOf(
          ownerId,
          pickedOwner,
          people.data?.data.find((person) => person.id === ownerId),
          rows?.find((row) => row.ownerId === ownerId)?.owner,
        )
      : null;
  const selectedCompany: Named | null = companyId
    ? nameOf(
        companyId,
        pickedCompany,
        companyRecord.data?.data,
        rows?.find((row) => row.company?.id === companyId)?.company,
      )
    : null;
  const selectedTag: Named | null = tagId
    ? nameOf(
        tagId,
        ...(ticketOptions.options?.tags ?? []),
        ...(rows ?? []).flatMap((row) => row.tags),
      )
    : null;

  const outletContext = useMemo<TicketsOutletContext>(
    () => ({ reload }),
    [reload],
  );
  // Back from a ticket's page: focus its row again, or the search box when the row is gone (A6).
  const focusSearch = useCallback(() => searchRef.current?.focus(), []);
  useFocusOnReturn(!active, focusSearch);

  // After "Retry", focus goes back to the search box once the list has answered (A6).
  const focusSearchAfterReloadRef = useRef(false);
  useEffect(() => {
    if (loading || !focusSearchAfterReloadRef.current) return;
    focusSearchAfterReloadRef.current = false;
    searchRef.current?.focus();
  }, [loading]);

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

  // Only All without any search or filter is an empty list; another empty view is a view with nothing in it (L7).
  const emptyList =
    rows !== undefined &&
    !error &&
    total === 0 &&
    !rowsFiltered &&
    shownView === 'all';

  const statusItems = [
    { value: 'open', label: t('tickets.filters.open') },
    ...TICKET_STATES.map((value) => ({
      value,
      label: t(`tickets.status.${value}`),
    })),
  ];
  const substatusGroups = (() => {
    const options = ticketOptions.options?.substatuses;
    if (!options || !status) return [];
    const states =
      status === 'open' ? (['pending', 'paused'] as const) : [status];
    return states.map((state) => ({
      label: status === 'open' ? t(`tickets.status.${state}`) : undefined,
      options: options[state].map((item) => ({
        value: item.id,
        label: format.substatusName(item),
      })),
    }));
  })();
  const priorityItems = PRIORITIES.map((value) => ({
    value,
    label: t(`services.priority.${value}`),
  }));
  const serviceItems = (services.data?.data ?? []).map((item) => ({
    value: item.id,
    label: item.name,
  }));
  const tagItems = (ticketOptions.options?.tags ?? []).map((item) => ({
    value: item.id,
    label: item.name,
  }));
  const sourceItems = TICKET_SOURCES.map((value) => ({
    value,
    label: t(`tickets.source.${value}`),
  }));
  const createdRange: DateRangeValue | undefined = (() => {
    const from = fromDateOnly(createdFrom);
    const to = fromDateOnly(createdTo);
    return from && to ? { from, to } : undefined;
  })();

  const chips: {
    readonly label: string;
    readonly value: string;
    readonly clear: () => void;
  }[] = [];
  if (companyId)
    chips.push({
      label: t('tickets.filters.company'),
      value: selectedCompany?.name ?? unknown,
      clear: () => {
        setPickedCompany(null);
        changeParams({ companyId: null });
      },
    });
  if (serviceId)
    chips.push({
      label: t('tickets.filters.service'),
      value:
        serviceItems.find((item) => item.value === serviceId)?.label ?? unknown,
      clear: () => changeParams({ serviceId: null }),
    });
  if (tagId)
    chips.push({
      label: t('tickets.filters.tag'),
      value: selectedTag?.name ?? unknown,
      clear: () => changeParams({ tagId: null }),
    });
  if (source)
    chips.push({
      label: t('tickets.filters.source'),
      value: t(`tickets.source.${source}`),
      clear: () => changeParams({ source: null }),
    });
  if (createdFrom || createdTo)
    chips.push({
      label: t('tickets.filters.created'),
      value: t('dateRange.range', {
        from: createdFrom ? format.date(createdFrom) : '…',
        to: createdTo ? format.date(createdTo) : '…',
      }),
      clear: () => changeParams({ createdFrom: null, createdTo: null }),
    });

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
          focusSearchAfterReloadRef.current = true;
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
          <EmptyTitle>{t('tickets.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {canCreate
              ? t('tickets.empty.description')
              : t('support.noCreatePermission')}
          </EmptyDescription>
        </EmptyHeader>
        {/* While the list is empty the primary action is only here (guideline L7). */}
        {canCreate ? <EmptyContent>{createButton}</EmptyContent> : null}
      </Empty>
    );
  } else if (
    total === 0 &&
    !rowsFiltered &&
    shownView !== null &&
    shownView !== 'all' &&
    isOneOfValues(TICKET_VIEWS, shownView)
  ) {
    const tab = shownView as Exclude<TicketView, 'all'>;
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
        emptyMessage={
          rowsFiltered ? (
            <div className='flex flex-col items-center gap-2'>
              <span>{t('tickets.empty.noResults')}</span>
              <Button variant='link' size='sm' onClick={clearFilters}>
                {t('support.filters.clear')}
              </Button>
            </div>
          ) : null
        }
      />
    );
  }

  const moreCount = chips.length;
  return (
    <PageContainer>
      <PageHeader
        title={t('tickets.title')}
        actions={
          <>
            {loading && rows !== undefined ? (
              <Spinner className='text-muted-foreground' />
            ) : null}
            {toolbar.toggle}
            {/* Decided from loaded data: none while loading, none while the empty state carries it (L7). */}
            {canCreate && rows !== undefined && !error && !emptyList
              ? createButton
              : null}
            <RefreshButton loading={loading} onRefresh={reload} />
          </>
        }
      />
      <nav
        aria-label={t('tickets.views.label')}
        className='flex flex-wrap gap-1 border-b pb-2'
      >
        {TICKET_VIEWS.map((tab) => (
          <NavLink
            key={tab}
            className={cn(
              buttonVariants({ variant: 'ghost', size: 'sm' }),
              'text-muted-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground',
            )}
            to={tabTarget(tab)}
          >
            {t(`tickets.views.${tab}`)}
          </NavLink>
        ))}
      </nav>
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
              placeholder={t('tickets.search.placeholder')}
              aria-label={t('tickets.search.label')}
            />
          </InputGroup>
        }
        filters={
          <>
            <FilterSelect
              value={status}
              allLabel={t('tickets.filters.allStatuses')}
              groups={[{ options: statusItems }]}
              onChange={(value) =>
                changeParams({ status: value, substatusId: null })
              }
              aria-label={t('tickets.filters.status')}
            />
            {status ? (
              <FilterSelect
                value={substatusId}
                allLabel={t('tickets.filters.allSubstatuses')}
                groups={substatusGroups}
                onChange={(value) => changeParams({ substatusId: value })}
                aria-label={t('tickets.filters.substatus')}
              />
            ) : null}
            <FilterSelect
              value={priority}
              allLabel={t('tickets.filters.allPriorities')}
              groups={[{ options: priorityItems }]}
              onChange={(value) => changeParams({ priority: value })}
              aria-label={t('tickets.filters.priority')}
            />
            {OWN_OWNER_VIEWS.includes(view) ? null : (
              <div className='w-full sm:w-40'>
                <RemotePicker
                  path='supportAssignees'
                  value={selectedOwner}
                  onChange={(owner) => {
                    setPickedOwner(owner);
                    changeParams({ ownerId: owner?.id ?? null });
                  }}
                  placeholder={t('tickets.filters.allOwners')}
                  aria-label={t('tickets.filters.owner')}
                />
              </div>
            )}
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    ref={moreRef}
                    variant='outline'
                    className='w-full sm:w-auto'
                  />
                }
              >
                <ListFilterIcon data-icon='inline-start' />
                {moreCount > 0
                  ? t('tickets.filters.moreCount', { count: moreCount })
                  : t('tickets.filters.more')}
              </PopoverTrigger>
              <PopoverContent align='start' className='w-auto min-w-72'>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor='tickets-filter-company'>
                      {t('tickets.filters.company')}
                    </FieldLabel>
                    <RemotePicker
                      id='tickets-filter-company'
                      path='ticketOptions/companies'
                      query={{ includeInactive: 'true' }}
                      value={selectedCompany}
                      onChange={(company) => {
                        setPickedCompany(company);
                        changeParams({ companyId: company?.id ?? null });
                      }}
                      placeholder={t('tickets.filters.allCompanies')}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor='tickets-filter-service'>
                      {t('tickets.filters.service')}
                    </FieldLabel>
                    <FilterSelect
                      id='tickets-filter-service'
                      className='w-full'
                      value={serviceId}
                      allLabel={t('tickets.filters.allServices')}
                      groups={[{ options: serviceItems }]}
                      onChange={(value) => changeParams({ serviceId: value })}
                      aria-label={t('tickets.filters.service')}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor='tickets-filter-tag'>
                      {t('tickets.filters.tag')}
                    </FieldLabel>
                    <FilterSelect
                      id='tickets-filter-tag'
                      className='w-full'
                      value={tagId}
                      allLabel={t('tickets.filters.allTags')}
                      groups={[{ options: tagItems }]}
                      onChange={(value) => changeParams({ tagId: value })}
                      aria-label={t('tickets.filters.tag')}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor='tickets-filter-source'>
                      {t('tickets.filters.source')}
                    </FieldLabel>
                    <FilterSelect
                      id='tickets-filter-source'
                      className='w-full'
                      value={source}
                      allLabel={t('tickets.filters.allSources')}
                      groups={[{ options: sourceItems }]}
                      onChange={(value) => changeParams({ source: value })}
                      aria-label={t('tickets.filters.source')}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor='tickets-filter-created'>
                      {t('tickets.filters.created')}
                    </FieldLabel>
                    <DateRangePicker
                      id='tickets-filter-created'
                      className='w-full'
                      value={createdRange}
                      locale={dateLocale}
                      onChange={(range) =>
                        changeParams({
                          createdFrom: range ? toDateOnly(range.from) : null,
                          createdTo: range ? toDateOnly(range.to) : null,
                        })
                      }
                      labels={{
                        placeholder: t('dateRange.placeholder'),
                        label: t('tickets.filters.created'),
                        range: (from, to) => t('dateRange.range', { from, to }),
                        presets: {
                          last7: t('dateRange.presets.last7'),
                          last30: t('dateRange.presets.last30'),
                          thisMonth: t('dateRange.presets.thisMonth'),
                          lastMonth: t('dateRange.presets.lastMonth'),
                          last90: t('dateRange.presets.last90'),
                        },
                      }}
                    />
                  </Field>
                </FieldGroup>
              </PopoverContent>
            </Popover>
            {hasFilters ? (
              <Button variant='ghost' onClick={clearFilters}>
                {t('support.filters.clear')}
              </Button>
            ) : null}
          </>
        }
        chips={
          chips.length > 0 ? (
            <div className='flex flex-wrap items-center gap-2'>
              {chips.map((chip) => {
                const label = t('tickets.filters.chip', {
                  label: chip.label,
                  value: chip.value,
                });
                return (
                  <Button
                    key={chip.label}
                    variant='secondary'
                    size='sm'
                    aria-label={t('tickets.filters.remove', {
                      label: chip.label,
                      value: chip.value,
                    })}
                    onClick={() => {
                      chip.clear();
                      // More filters when the panel is open, else the toggle that opens it.
                      (moreRef.current ?? toggleRef.current)?.focus();
                    }}
                  >
                    <span className='max-w-96 truncate' title={label}>
                      {label}
                    </span>
                    <XIcon data-icon='inline-end' />
                  </Button>
                );
              })}
            </div>
          ) : null
        }
      />
      {content}
      {/* The create dialog and the ticket page render here and refresh the list through its context. */}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}
