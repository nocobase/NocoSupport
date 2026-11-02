import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { ListTodoIcon, SearchIcon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { matchPath, Outlet, useLocation, useResolvedPath } from 'react-router';

import { DataTable } from '#components/data-table';
import { ListToolbar } from '#components/list-toolbar';
import { useListToolbar } from '#hooks/use-list-toolbar';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import {
  Empty,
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

import { LoadError } from './load-error.js';
import { MyWorkTabs } from './tasks/my-work-tabs.js';
import { useFocusOnReturn } from './use-focus-on-return.js';
import { TableSkeleton } from './skeletons.js';
import { type TicketColumn, useTicketColumns } from './tickets/columns.js';
import { FilterSelect } from './tickets/filter-select.js';
import { RefreshButton } from './tickets/refresh-button.js';
import type { TicketsOutletContext, TicketSummary } from './tickets/types.js';
import type { ListBody } from './types.js';

const PAGE_SIZES = [10, 20, 50] as const;
// No default column sort: without one the list keeps the urgency order (design §3.5). The title, company and role do
// not sort (Chinese text, other tables, or derived); ids are the server's `sort` values.
const TABLE_OPTIONS = {
  defaultPageSize: 20,
  pageSizeOptions: PAGE_SIZES,
  sortColumns: [
    'number',
    'status',
    'slaDueAt',
    'priority',
    'updatedAt',
  ] as const,
  defaultSorting: [],
};
const ROLES = ['owner', 'participant'] as const;
// Module constants, so the columns stay memoized and a re-render of the list does not remount its cells.
const COLUMNS: readonly TicketColumn[] = [
  'number',
  'title',
  'status',
  'sla',
  'priority',
  'company',
  'me',
  'updatedAt',
];
const SORTABLE_COLUMNS: readonly TicketColumn[] = [
  'number',
  'status',
  'sla',
  'priority',
  'updatedAt',
];

/**
 * Route `/my-tickets`: the tickets the signed-in person owns or takes part in, the most urgent first — breached, at
 * risk, new, other open, paused — and done ones only on request (design §3.5). Its Tasks tab is the child route
 * `tasks`, which draws the page itself (tasks design §3.8).
 */
export default function MyTicketsPage(): ReactElement {
  const location = useLocation();
  const own = useResolvedPath('.').pathname;
  if (matchPath({ path: `${own}/tasks`, end: false }, location.pathname))
    return <Outlet />;
  return <MyTicketsList basePath={own} />;
}

function MyTicketsList({
  basePath,
}: {
  readonly basePath: string;
}): ReactElement {
  const { t } = useTranslation();
  const { session } = useAuthentication();
  const searchRef = useRef<HTMLInputElement>(null);
  const { active } = useListLocation();
  const { searchParams, search, text, inputProps, updateParams, clear } =
    useUrlSearch({ resetParams: ['page'] });
  const roleParam = searchParams.get('role');
  const role = ROLES.find((item) => item === roleParam);
  const includeDone = searchParams.get('includeDone') === 'true';
  const { paginationState, sortingState } = readTableUrlState(
    searchParams,
    TABLE_OPTIONS,
  );
  const sort = sortingState[0];

  function changeParam(name: string, value: string | null): void {
    updateParams((params) => {
      if (value) params.set(name, value);
      else params.delete(name);
      params.delete('page');
    });
  }
  const hasFilters = text.trim() !== '' || Boolean(role || includeDone);
  // The filter toggle: in the header before the create button; the panel, with the search first, under it.
  const toolbar = useListToolbar({
    searchRef,
    activeCount: [search, role, includeDone].filter(Boolean).length,
  });
  function clearFilters(): void {
    clear((params) => {
      params.delete('role');
      params.delete('includeDone');
    });
    searchRef.current?.focus();
  }

  const remote = new URLSearchParams({
    view: 'mine',
    ...(search ? { q: search } : {}),
    ...(role ? { role } : {}),
    ...(includeDone ? { includeDone: 'true' } : {}),
    page: String(paginationState.pageIndex + 1),
    pageSize: String(paginationState.pageSize),
    ...(sort
      ? { sort: sort.id, order: sort.desc ? 'desc' : 'asc' }
      : { sort: 'attention' }),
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
  const rowsFiltered = ['q', 'role', 'includeDone'].some((name) =>
    shownQuery.get(name),
  );

  const focusSearchAfterReloadRef = useRef(false);
  useEffect(() => {
    if (loading || !focusSearchAfterReloadRef.current) return;
    focusSearchAfterReloadRef.current = false;
    searchRef.current?.focus();
  }, [loading]);
  const outletContext = useMemo<TicketsOutletContext>(
    () => ({ reload }),
    [reload],
  );
  // Back from a ticket's page: focus its row again, or the search box when the row is gone (A6).
  const focusSearch = useCallback(() => searchRef.current?.focus(), []);
  useFocusOnReturn(!active, focusSearch);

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
  } else if (total === 0 && !rowsFiltered) {
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <ListTodoIcon />
          </EmptyMedia>
          <EmptyTitle>{t('myTickets.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {t('myTickets.empty.description')}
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

  return (
    <PageContainer>
      <PageHeader
        title={t('myTickets.title')}
        actions={
          <>
            {loading && rows !== undefined ? (
              <Spinner className='text-muted-foreground' />
            ) : null}
            {toolbar.toggle}
            <RefreshButton loading={loading} onRefresh={reload} />
          </>
        }
      />
      <MyWorkTabs basePath={basePath} />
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
        persistent={
          // The sort is not a filter: its reset stays visible while the filters are closed.
          sort ? (
            <Button
              variant='ghost'
              onClick={() =>
                updateParams((params) => {
                  params.delete('sort');
                  params.delete('order');
                  params.delete('page');
                })
              }
            >
              {t('myTickets.resetSort')}
            </Button>
          ) : null
        }
        filters={
          <>
            <FilterSelect
              className='w-full sm:w-40'
              value={role}
              allLabel={t('myTickets.role.all')}
              groups={[
                {
                  options: ROLES.map((value) => ({
                    value,
                    label: t(`myTickets.role.${value}`),
                  })),
                },
              ]}
              onChange={(value) => changeParam('role', value)}
              aria-label={t('myTickets.role.label')}
            />
            <FilterSelect
              className='w-full sm:w-40'
              value={includeDone ? 'true' : undefined}
              allLabel={t('myTickets.scope.open')}
              groups={[
                {
                  options: [{ value: 'true', label: t('myTickets.scope.all') }],
                },
              ]}
              onChange={(value) => changeParam('includeDone', value)}
              aria-label={t('myTickets.scope.label')}
            />
            {hasFilters ? (
              <Button variant='ghost' onClick={clearFilters}>
                {t('support.filters.clear')}
              </Button>
            ) : null}
          </>
        }
      />
      {content}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}
