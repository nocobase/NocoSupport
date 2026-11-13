import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { type ReactElement, useState } from 'react';
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router';

import { DataTable } from '#components/data-table';
import { AppliedFiltersBar, FilterMenu } from '#components/filter-menu';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';
import { useUrlSearch } from '#hooks/use-url-search';

import { ChannelSettingsLink } from '../channel-settings-link.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';
import type { FormRequest, FormRequestState } from './types.js';
import { useIntakeChanged } from '../live.js';
import { useRefreshFormRequestsCount } from './pending-count.js';
import { RelativeTime } from '../relative-time.js';

const VIEWS: readonly FormRequestState[] = ['pending', 'converted', 'ignored'];

/**
 * Route `/form-requests`: what the web form brought in, waiting for a person; or, as the mail list's views are, what
 * became a ticket and what was ignored. Words of the subject or of who wrote it are searched from the Filters menu.
 */
export default function FormRequestsPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const format = useTicketFormat();
  // In the address, so a request opened from a view returns to it.
  const [params] = useSearchParams();
  const requested = params.get('view');
  const view = VIEWS.find((v) => v === requested) ?? 'pending';
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });
  // Words typed in the Filters menu's box, in the address as `q`.
  const { search, inputProps, clear: clearSearch } = useUrlSearch();
  // New words start from the first page: noticed while rendering, so the old page is never asked for.
  const [pagedFor, setPagedFor] = useState(search);
  if (pagedFor !== search) {
    setPagedFor(search);
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  }
  const query = new URLSearchParams({
    view,
    page: String(pagination.pageIndex + 1),
    pageSize: String(pagination.pageSize),
    ...(search ? { q: search } : {}),
  });
  const request = useListData<{ data: FormRequest[]; meta: { total: number } }>(
    `formRequests?${query}`,
    { keepPreviousData: true },
  );
  // A request coming in, or dealt with elsewhere, shows at once, so the page has no refresh button.
  useIntakeChanged('forms', request.reload);
  // A request made a ticket or set aside here changes the sidebar's count too.
  const refreshCount = useRefreshFormRequestsCount();
  const filterKeyword = {
    applied: search,
    inputProps,
    onClear: () => clearSearch(),
    placeholder: t('listToolbar.searchIn.formRequests'),
  };
  // A view's address: the words hold across views.
  const viewSearch = (tab: FormRequestState) => {
    const result = new URLSearchParams(params);
    if (tab === 'pending') result.delete('view');
    else result.set('view', tab);
    return result.toString();
  };
  // A time as a few words, the mail list's way, its date and hour under the pointer.
  const when = (at: string) => (
    <RelativeTime
      at={at}
      full={format.dateTime(at)}
      className='text-xs whitespace-nowrap text-muted-foreground'
    />
  );
  // A request's drawer, where it is made a ticket or set aside.
  const open = (row: FormRequest) =>
    void navigate({ pathname: row.id, search: location.search });
  // When a person decided, and who, under it.
  const decided = (row: FormRequest) =>
    row.decidedAt ? (
      <span className='flex flex-col'>
        {when(row.decidedAt)}
        {row.decidedBy?.name || row.state === 'converted' ? (
          <span className='text-xs text-muted-foreground'>
            {row.decidedBy?.name ?? t('formRequests.automatic')}
          </span>
        ) : null}
      </span>
    ) : (
      '—'
    );
  const columns: ColumnDef<FormRequest>[] = [
    {
      // What was asked: the subject over the start of the request, as the mail list shows a mail; under half the
      // width, leaving the rest room to read.
      id: 'title',
      header: t('formRequests.content'),
      meta: { className: 'w-[45%] max-w-0' },
      cell: ({ row }) => (
        <div className='flex min-w-0 flex-col gap-0.5'>
          <Link
            className='truncate leading-snug font-medium hover:text-primary'
            to={{ pathname: row.original.id, search: location.search }}
          >
            {row.original.title}
          </Link>
          {row.original.preview ? (
            <span
              className='truncate text-xs text-muted-foreground'
              title={row.original.preview}
            >
              {row.original.preview}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      // Who wrote it: their name over their address, as a mail's sender.
      id: 'from',
      header: t('formRequests.from'),
      meta: { className: 'w-64 max-w-64' },
      cell: ({ row }) => (
        <div className='flex min-w-0 flex-col'>
          <span className='truncate leading-snug' title={row.original.name}>
            {row.original.name}
          </span>
          <span
            className='truncate text-xs text-muted-foreground'
            title={row.original.email}
          >
            {row.original.email}
          </span>
        </div>
      ),
    },
    view === 'converted'
      ? {
          id: 'ticket',
          header: t('formRequests.ticket'),
          cell: ({ row }) =>
            row.original.ticket ? (
              <Link
                className='hover:text-primary'
                to={`/tickets/all/${encodeURIComponent(row.original.ticket.id)}`}
              >
                <span className='text-muted-foreground tabular-nums'>
                  #{row.original.ticket.number}
                </span>{' '}
                {row.original.ticket.title}
              </Link>
            ) : (
              '—'
            ),
        }
      : {
          id: 'company',
          header: t('formRequests.companyColumn'),
          meta: { className: 'w-56 max-w-56' },
          cell: ({ row }) => (
            <span className='block truncate' title={row.original.company ?? ''}>
              {row.original.company ?? '—'}
            </span>
          ),
        },
    {
      id: 'createdAt',
      header: t('formRequests.received'),
      meta: { className: 'w-28' },
      cell: ({ row }) => when(row.original.createdAt),
    },
    ...(view === 'pending'
      ? []
      : [
          {
            id: 'decidedAt',
            header: t(
              view === 'converted'
                ? 'formRequests.convertedAt'
                : 'formRequests.ignoredAt',
            ),
            meta: { className: 'w-32' },
            cell: ({ row }) => decided(row.original),
          } satisfies ColumnDef<FormRequest>,
        ]),
  ];
  return (
    <>
      <PageContainer>
        <PageHeader
          title={t('formRequests.title')}
          description={t('formRequests.description')}
          // Beside the page's name: the filters, then which requests, as on the mail list.
          actions={
            <>
              {request.loading && request.data ? (
                <Spinner className='text-muted-foreground' />
              ) : null}
              <FilterMenu
                dimensions={[]}
                keyword={filterKeyword}
                onClear={() => clearSearch()}
              />
              <nav
                aria-label={t('formRequests.view')}
                className='flex h-8 items-center gap-0.5 rounded-lg border bg-background p-0.5'
              >
                {VIEWS.map((tab) => (
                  <Link
                    key={tab}
                    className='flex h-full items-center rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-accent-foreground'
                    aria-current={view === tab ? 'page' : undefined}
                    replace
                    to={{ search: viewSearch(tab) }}
                    onClick={() =>
                      setPagination((p) => ({ ...p, pageIndex: 0 }))
                    }
                  >
                    {t(`formRequests.views.${tab}`)}
                  </Link>
                ))}
              </nav>
              <ChannelSettingsLink settings='support.webForm' />
            </>
          }
        />
        <div className='flex flex-col gap-4'>
          {/* The words applied, at the top of the list. */}
          <AppliedFiltersBar dimensions={[]} keyword={filterKeyword} />
          {request.error ? (
            <LoadError error={request.error} onRetry={request.reload} />
          ) : !request.data ? (
            <TableSkeleton />
          ) : (
            <DataTable
              columns={columns}
              data={request.data.data}
              manualPagination
              rowCount={request.data.meta.total}
              paginationState={pagination}
              onPaginationChange={setPagination}
              pageSizeOptions={[20, 50, 100]}
              // Nothing here is selected; the whole row opens the request.
              showSelectedCount={false}
              onRowClick={(row) => open(row.original)}
              listState={
                search && request.data.data.length === 0
                  ? 'no-results'
                  : undefined
              }
              onClearFilters={() => clearSearch()}
              // The page's own list, ruled as the mail list and a channel's groups are.
              variant='ruled'
            />
          )}
        </div>
      </PageContainer>
      <Outlet
        context={{
          reload: () => {
            setPagination((current) => ({ ...current, pageIndex: 0 }));
            request.reload();
            refreshCount();
          },
        }}
      />
    </>
  );
}
