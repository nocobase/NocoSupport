import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { CircleCheckIcon, BanIcon, InboxIcon } from 'lucide-react';
import { type ReactElement, useCallback, useState } from 'react';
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
import { TAB_ROW_NAV, tabLinkClassName } from '#components/tab-link';
import { useListData } from '#hooks/use-list-data';
import { useUrlSearch } from '#hooks/use-url-search';
import { cn } from 'cn';

import { ChannelSettingsLink } from '../channel-settings-link.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';
import type { FormRequest, FormRequestState } from './types.js';
import { useIntakeChanged } from '../live.js';
import {
  useFormRequestsTotal,
  useRefreshFormRequestsCount,
} from './pending-count.js';
import { RelativeTime } from '../relative-time.js';
import { Hint } from '#components/hint';

const VIEWS: readonly FormRequestState[] = ['pending', 'converted', 'ignored'];
// Each view's mark beside its name, as the mail page marks its views.
const VIEW_ICONS = {
  pending: InboxIcon,
  converted: CircleCheckIcon,
  ignored: BanIcon,
} as const;
const VIEW_COLORS = {
  pending: 'text-primary',
  converted: 'text-(--status-success)',
  ignored: 'text-muted-foreground',
} as const;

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
  // How many each view holds, beside its name: waiting requests as the sidebar counts them, the others read for their
  // total.
  const waitingCount = useFormRequestsTotal() ?? 0;
  const convertedCount = useListData<{ meta: { total: number } }>(
    'formRequests?view=converted&page=1&pageSize=1',
  );
  const ignoredCount = useListData<{ meta: { total: number } }>(
    'formRequests?view=ignored&page=1&pageSize=1',
  );
  const viewCounts: Record<FormRequestState, number | undefined> = {
    pending: waitingCount,
    converted: convertedCount.data?.meta.total,
    ignored: ignoredCount.data?.meta.total,
  };
  const { reload: readList } = request;
  const { reload: readConverted } = convertedCount;
  const { reload: readIgnored } = ignoredCount;
  // The list with the views' counts beside it.
  const readAgain = useCallback(() => {
    readList();
    readConverted();
    readIgnored();
  }, [readList, readConverted, readIgnored]);
  // A request coming in, or dealt with elsewhere, shows at once, so the page has no refresh button.
  useIntakeChanged('forms', readAgain);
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
        {/* Who set it aside; how a ticket was made is said under the ticket. */}
        {row.state === 'ignored' && row.decidedBy?.name ? (
          <span className='text-xs text-muted-foreground'>
            {row.decidedBy.name}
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
      // Narrower beside a ticket, which takes room of its own.
      meta: {
        className: view === 'converted' ? 'w-[35%] max-w-0' : 'w-[45%] max-w-0',
      },
      cell: ({ row }) => (
        <div className='flex min-w-0 flex-col gap-0.5'>
          <Link
            className='truncate leading-snug font-medium hover:text-primary'
            to={{ pathname: row.original.id, search: location.search }}
          >
            {row.original.title}
          </Link>
          {row.original.preview ? (
            <Hint
              text={row.original.preview}
              render={
                <span className='truncate text-xs text-muted-foreground' />
              }
            >
              {row.original.preview}
            </Hint>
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
          <Hint
            text={row.original.name}
            render={<span className='truncate leading-snug' />}
          >
            {row.original.name}
          </Hint>
          <Hint
            text={row.original.email}
            render={<span className='truncate text-xs text-muted-foreground' />}
          >
            {row.original.email}
          </Hint>
        </div>
      ),
    },
    // The company they gave, whatever became of the request.
    {
      id: 'company',
      header: t('formRequests.companyColumn'),
      meta: { className: 'w-56 max-w-56' },
      cell: ({ row }) => (
        <Hint
          text={row.original.company ?? ''}
          render={<span className='block truncate' />}
        >
          {row.original.company ?? '—'}
        </Hint>
      ),
    },
    // A ticket made of it: in the processed view, beside the company.
    ...(view === 'converted'
      ? [
          {
            id: 'ticket',
            header: t('formRequests.ticket'),
            meta: { className: 'w-72 max-w-72' },
            // The ticket, and under it how it was made: by whom, or by itself, as those from a known
            // contact's address were until 2026-12-25.
            cell: ({ row }) => (
              <div className='flex min-w-0 flex-col gap-0.5'>
                {row.original.ticket ? (
                  <Link
                    className='truncate leading-snug hover:text-primary'
                    to={`/tickets/everything/${encodeURIComponent(row.original.ticket.id)}`}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <span className='text-muted-foreground tabular-nums'>
                      #{row.original.ticket.number}
                    </span>{' '}
                    {row.original.ticket.title}
                  </Link>
                ) : (
                  <span>—</span>
                )}
                <span className='truncate text-xs text-muted-foreground'>
                  {row.original.decidedBy?.name
                    ? t('formRequests.convertedBy', {
                        name: row.original.decidedBy.name,
                      })
                    : t('formRequests.automatic')}
                </span>
              </div>
            ),
          } satisfies ColumnDef<FormRequest>,
        ]
      : []),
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
        {/* As the mail page's: the views right after the title, each with its mark and how many it holds, the tools at
            the far end, wrapping as they must on a narrow screen; no description under it. Links, in the address, so a
            request opened from one returns to it. */}
        <div className='@container'>
          <div className='flex flex-wrap items-center gap-x-6 gap-y-2'>
            <PageHeader title={t('formRequests.title')} />
            <nav aria-label={t('formRequests.view')} className={TAB_ROW_NAV}>
              {VIEWS.map((tab) => {
                const Icon = VIEW_ICONS[tab];
                return (
                  <Link
                    key={tab}
                    aria-current={view === tab ? 'page' : undefined}
                    className={tabLinkClassName('default', 'gap-2')}
                    replace
                    to={{ search: viewSearch(tab) }}
                    onClick={() =>
                      setPagination((p) => ({ ...p, pageIndex: 0 }))
                    }
                  >
                    <Icon
                      aria-hidden='true'
                      className={cn('size-4 shrink-0', VIEW_COLORS[tab])}
                    />
                    {t(`formRequests.views.${tab}`)}
                    {viewCounts[tab] !== undefined ? (
                      <span className='font-normal text-muted-foreground tabular-nums'>
                        {viewCounts[tab]}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </nav>
            <div className='ml-auto flex flex-wrap items-center gap-1'>
              {request.loading && request.data ? (
                <Spinner className='text-muted-foreground' />
              ) : null}
              <FilterMenu
                dimensions={[]}
                keyword={filterKeyword}
                onClear={() => clearSearch()}
              />
              <ChannelSettingsLink settings='support.webForm' />
            </div>
          </div>
        </div>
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
              // On a phone each request is a ruled row, as a mail is: what they asked with when at its right, the start of
              // what they wrote across the row, then who wrote it with their company and address, and in the processed view the ticket made of it at
              // their right, rather than a table wider than the screen.
              renderCard={(row) => {
                const item = row.original;
                return (
                  <Link
                    to={{ pathname: item.id, search: location.search }}
                    className='flex flex-col gap-1 border-b px-4 py-3 text-sm transition-colors outline-none hover:bg-tint focus-visible:bg-tint sm:px-6'
                  >
                    <span className='flex min-w-0 items-baseline gap-3'>
                      <span className='min-w-0 flex-1 truncate leading-snug font-medium'>
                        {item.title}
                      </span>
                      <span className='shrink-0 text-xs text-muted-foreground'>
                        {when(item.createdAt)}
                      </span>
                    </span>
                    {item.preview ? (
                      <span className='truncate text-xs text-muted-foreground'>
                        {item.preview}
                      </span>
                    ) : null}
                    <span className='flex min-w-0 items-baseline gap-3'>
                      <span className='min-w-0 flex-1 truncate'>
                        {item.name}
                        <span className='text-xs text-muted-foreground'>
                          {' '}
                          {item.company
                            ? `${item.company} · ${item.email}`
                            : item.email}
                        </span>
                      </span>
                      {view === 'converted' && item.ticket ? (
                        <Hint
                          text={`#${item.ticket.number} ${item.ticket.title}`}
                          render={
                            <span className='shrink-0 text-xs text-muted-foreground tabular-nums' />
                          }
                        >
                          #{item.ticket.number}
                        </Hint>
                      ) : null}
                    </span>
                  </Link>
                );
              }}
            />
          )}
        </div>
      </PageContainer>
      <Outlet
        context={{
          reload: () => {
            setPagination((current) => ({ ...current, pageIndex: 0 }));
            readAgain();
            refreshCount();
          },
        }}
      />
    </>
  );
}
