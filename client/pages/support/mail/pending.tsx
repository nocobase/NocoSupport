import { useTranslation } from '@nocobase/i18n/client';
import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { BanIcon, CircleCheckIcon, InboxIcon, MailIcon } from 'lucide-react';
import { type ReactElement, useCallback, useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useSearchParams } from 'react-router';

import { DataTablePagination } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import {
  AppliedFiltersBar,
  type FilterDimension,
  FilterMenu,
} from '#components/filter-menu';
import { PageHeader } from '#components/page-header';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import { Spinner } from '#components/ui/spinner';
import { tabLinkClassName } from '#components/tab-link';
import { useListData } from '#hooks/use-list-data';
import { useUrlSearch } from '#hooks/use-url-search';
import { cn } from 'cn';

import { ChannelSettingsLink } from '../channel-settings-link.js';
import { LoadError } from '../load-error.js';
import { useIntakeChanged } from '../live.js';
import {
  usePendingMailBadge,
  useRefreshPendingMailCount,
} from './pending-count.js';
import {
  PendingMailRow,
  PendingMailRowsHeader,
  PendingMailRowsSkeleton,
  ROW_STACK,
} from './pending-rows.js';
import type { PendingMail } from './types.js';
import { useMailReason } from './use-mail-reason.js';

// What each view can be filtered by besides the mailbox: why mail waits, why it was ignored, how it was handled.
const REASON_OPTIONS: Record<'pending' | 'ignored' | 'processed', string[]> = {
  pending: [
    'MAIL_SENDER_UNKNOWN',
    'MAIL_CONTACT_INACTIVE',
    'MAIL_THREAD_FORBIDDEN',
    'MAIL_THREAD_NOT_FOUND',
    'MAIL_THREAD_CONFLICT',
    'MAIL_TICKET_CLOSED',
    'MAIL_CONTENT_INCOMPLETE',
    'MAIL_PROCESSING_FAILED',
  ],
  ignored: ['MAIL_FILTERED', 'MAIL_SENDER_IGNORED', 'manual'],
  processed: ['auto', 'manual'],
};

const PAGE_SIZES = [20, 50, 100] as const;

// Each view's mark beside its name, as the task list marks its views: what waits in the primary colour, what was handled
// in the success colour a done task has, what was set aside muted.
const VIEW_ICONS = {
  pending: InboxIcon,
  processed: CircleCheckIcon,
  ignored: BanIcon,
} as const;
const VIEW_COLORS = {
  pending: 'text-primary',
  processed: 'text-(--status-success)',
  ignored: 'text-muted-foreground',
} as const;
const REFRESH_MS = 60_000;

/**
 * Route `/pending-mail`: mail waiting for a person, or what was ignored, laid out as the company list is: the
 * choices in the header, one ruled row per mail that opens it, then the pages.
 */
export default function PendingMailPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const refreshCount = useRefreshPendingMailCount();
  const open = (id: string) => ({ pathname: id, search: location.search });
  // In the address, so a mail opened from either view returns to it.
  const [params, setParams] = useSearchParams();
  const requested = params.get('view');
  const view =
    requested === 'ignored' || requested === 'processed'
      ? requested
      : 'pending';
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });
  // The filters, in the address too: the support mailbox, and why mail waits, was ignored, or how it was handled.
  const mailboxId = params.get('mailbox') ?? undefined;
  const reasonParam = params.get('reason') ?? undefined;
  const reasonOptions = REASON_OPTIONS[view];
  const reason = reasonOptions.includes(reasonParam ?? '')
    ? reasonParam
    : undefined;
  // Words of the subject or the sender, typed in the Filters menu's box, in the address as `q`.
  const { search, inputProps, clear: clearSearch } = useUrlSearch();
  const filtered = Boolean(mailboxId || reason || search);
  // New words start from the first page, as a filter does: noticed while rendering, so the old page is never asked for.
  const [pagedFor, setPagedFor] = useState(search);
  if (pagedFor !== search) {
    setPagedFor(search);
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  }
  const setFilter = (name: string, value: string | null) => {
    setPagination((p) => ({ ...p, pageIndex: 0 }));
    setParams(
      (old) => {
        const result = new URLSearchParams(old);
        if (value) result.set(name, value);
        else result.delete(name);
        return result;
      },
      { replace: true },
    );
  };
  const query = new URLSearchParams({
    view,
    page: String(pagination.pageIndex + 1),
    pageSize: String(pagination.pageSize),
    ...(mailboxId ? { mailboxId } : {}),
    ...(search ? { q: search } : {}),
    ...(reason
      ? { [view === 'processed' ? 'handled' : 'reason']: reason }
      : {}),
  });
  const request = useListData<{ data: PendingMail[]; meta: { total: number } }>(
    `pendingMail?${query}`,
    { keepPreviousData: true },
  );
  // How many each view holds, beside its name: waiting mail as the sidebar counts it, the others read for their total.
  const waitingCount = usePendingMailBadge().pendingMail;
  const processedCount = useListData<{ meta: { total: number } }>(
    'pendingMail?view=processed&page=1&pageSize=1',
  );
  const ignoredCount = useListData<{ meta: { total: number } }>(
    'pendingMail?view=ignored&page=1&pageSize=1',
  );
  const viewCounts: Record<
    'pending' | 'processed' | 'ignored',
    number | undefined
  > = {
    pending: waitingCount,
    processed: processedCount.data?.meta.total,
    ignored: ignoredCount.data?.meta.total,
  };
  const mailboxes = useListData<{
    data: { id: string; address: string; displayName: string }[];
  }>('pendingMail/mailboxes');
  const mailReason = useMailReason();
  const reasonLabel = (value: string) =>
    view === 'processed'
      ? t(value === 'manual' ? 'mail.handledManual' : 'mail.handledAuto')
      : view === 'ignored' && value === 'manual'
        ? t('mail.ignoredByPerson')
        : mailReason(value);
  const rows = request.data?.data;
  const total = request.data?.meta.total ?? 0;
  const { reload: readList } = request;
  const { reload: readProcessed } = processedCount;
  const { reload: readIgnored } = ignoredCount;
  // The list with the views' counts beside it.
  const readAgain = useCallback(() => {
    readList();
    readProcessed();
    readIgnored();
  }, [readList, readProcessed, readIgnored]);
  const reload = () => {
    readAgain();
    refreshCount();
  };
  // No refresh button: mail is checked every minute, so the list reads again at that pace, and at once when the page
  // is looked at again.
  useEffect(() => {
    const again = () => {
      if (document.visibilityState === 'visible') readAgain();
    };
    const timer = setInterval(again, REFRESH_MS);
    document.addEventListener('visibilitychange', again);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', again);
    };
  }, [readAgain]);
  // At once when mail comes in or is dealt with, here or elsewhere.
  useIntakeChanged('mail', readAgain);

  // No table on screen: the instance only drives the pages below the rows.
  // eslint-disable-next-line react-hooks/incompatible-library
  const pager = useReactTable<PendingMail>({
    data: rows ?? [],
    columns: [],
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    autoResetPageIndex: false,
    rowCount: total,
    state: { pagination },
    onPaginationChange: setPagination,
  });

  // The filters, in the Filters menu as on the other lists: which support mailbox, and the reason (or how it was
  // handled) the view knows.
  const filterDimensions: FilterDimension[] = [
    {
      key: 'mailbox',
      label: t('mail.filterMailbox'),
      // A mailbox by its name, its address muted under it; by its address alone when it has no name.
      options: (mailboxes.data?.data ?? []).map((m) => ({
        value: m.id,
        label: m.displayName || m.address,
        ...(m.displayName ? { description: m.address } : {}),
      })),
      value: mailboxId ?? null,
      onChange: (value) => setFilter('mailbox', value),
    },
    {
      key: 'reason',
      label: t(
        view === 'processed' ? 'mail.filterHandling' : 'mail.filterReason',
      ),
      options: reasonOptions.map((value) => ({
        value,
        label: reasonLabel(value),
      })),
      value: reason ?? null,
      onChange: (value) => setFilter('reason', value),
    },
  ];
  const filterKeyword = {
    applied: search,
    inputProps,
    onClear: () => clearSearch(),
    placeholder: t('listToolbar.searchIn.mail'),
  };
  // A view's address: a reason belongs to its view; the mailbox holds across them.
  const viewSearch = (tab: 'pending' | 'processed' | 'ignored') => {
    const result = new URLSearchParams(params);
    if (tab === 'pending') result.delete('view');
    else result.set('view', tab);
    result.delete('reason');
    return result.toString();
  };
  const clearFilters = () => {
    setPagination((p) => ({ ...p, pageIndex: 0 }));
    setParams(
      (old) => {
        const result = new URLSearchParams(old);
        result.delete('mailbox');
        result.delete('reason');
        result.delete('q');
        return result;
      },
      { replace: true },
    );
  };

  let content: ReactElement;
  if (request.error) {
    content = <LoadError error={request.error} onRetry={request.reload} />;
  } else if (rows === undefined) {
    content = <PendingMailRowsSkeleton />;
  } else if (rows.length === 0) {
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <MailIcon />
          </EmptyMedia>
          <EmptyTitle>
            {t(
              filtered
                ? 'mail.noMatches'
                : view === 'ignored'
                  ? 'mail.noIgnored'
                  : view === 'processed'
                    ? 'mail.noProcessed'
                    : 'mail.noPending',
            )}
          </EmptyTitle>
          {filtered ? null : (
            <EmptyDescription>
              {t(
                view === 'ignored'
                  ? 'mail.noIgnoredHint'
                  : view === 'processed'
                    ? 'mail.noProcessedHint'
                    : 'mail.noPendingHint',
              )}
            </EmptyDescription>
          )}
        </EmptyHeader>
      </Empty>
    );
  } else {
    content = (
      <div className='flex flex-col gap-4'>
        {/* The rows start right under the titles' rule. */}
        <div className='flex flex-col'>
          <PendingMailRowsHeader view={view} />
          <ul
            aria-label={t('mail.pending')}
            className={cn(
              ROW_STACK,
              'transition-opacity',
              request.loading && 'opacity-60',
            )}
          >
            {rows.map((mail) => (
              <PendingMailRow
                key={mail.id}
                mail={mail}
                // Every row opens the mail; a processed one's ticket opens from its own link in the row.
                to={open(mail.id)}
              />
            ))}
          </ul>
        </div>
        <DataTablePagination
          table={pager}
          pageSizeOptions={PAGE_SIZES}
          showSelectedCount={false}
          disabled={request.loading}
        />
      </div>
    );
  }

  return (
    <>
      <PageContainer>
        <div className='flex flex-col gap-1'>
          {/* As the task list's views: the views right after the title, each with its mark and how many it holds, the
              list's tools at the far end, wrapping as they must on a narrow screen. Links, in the address, so a mail
              opened from one returns to it. */}
          <div className='flex flex-wrap items-center gap-x-6 gap-y-2'>
            <PageHeader title={t('mail.pending')} />
            <nav
              aria-label={t('mail.pendingView')}
              className='flex flex-wrap gap-1'
            >
              {(['pending', 'processed', 'ignored'] as const).map((tab) => {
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
                    {t(`mail.${tab}Tab`)}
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
              {request.loading && rows !== undefined ? (
                <Spinner className='text-muted-foreground' />
              ) : null}
              <FilterMenu
                dimensions={filterDimensions}
                keyword={filterKeyword}
                onClear={clearFilters}
              />
              <ChannelSettingsLink settings='support.mailboxes' />
            </div>
          </div>
        </div>
        <div className='flex flex-col gap-4'>
          {/* The filters applied, at the top of the list. */}
          <AppliedFiltersBar
            dimensions={filterDimensions}
            keyword={filterKeyword}
          />
          {content}
        </div>
      </PageContainer>
      <Outlet
        context={{
          reload: () => {
            setPagination((p) => ({ ...p, pageIndex: 0 }));
            reload();
          },
        }}
      />
    </>
  );
}
