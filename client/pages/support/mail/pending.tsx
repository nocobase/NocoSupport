import { useTranslation } from '@nocobase/i18n/client';
import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { MailIcon } from 'lucide-react';
import { type ReactElement, useEffect, useState } from 'react';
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
import { useListData } from '#hooks/use-list-data';
import { useUrlSearch } from '#hooks/use-url-search';
import { cn } from 'cn';

import { ChannelSettingsLink } from '../channel-settings-link.js';
import { LoadError } from '../load-error.js';
import { useIntakeChanged } from '../live.js';
import { useRefreshPendingMailCount } from './pending-count.js';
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
  const reload = () => {
    request.reload();
    refreshCount();
  };
  // No refresh button: mail is checked every minute, so the list reads again at that pace, and at once when the page
  // is looked at again.
  const { reload: readAgain } = request;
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
        <PageHeader
          title={t('mail.pending')}
          description={t('mail.pendingHint')}
          // Beside the page's name: the filters, then which mail.
          actions={
            <>
              {request.loading && rows !== undefined ? (
                <Spinner className='text-muted-foreground' />
              ) : null}
              <FilterMenu
                dimensions={filterDimensions}
                keyword={filterKeyword}
                onClear={clearFilters}
              />
              {/* The lists as the page's views, right of the filters: a framed switch on the page's own ground, so it
                  stands out from the header's tint, the current view in the accent the sidebar marks its current
                  page with. Links, in the address, so a mail opened from one returns to it. */}
              <nav
                aria-label={t('mail.pendingView')}
                className='flex h-8 items-center gap-0.5 rounded-lg border bg-background p-0.5'
              >
                {(['pending', 'processed', 'ignored'] as const).map((tab) => (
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
                    {t(`mail.${tab}Tab`)}
                  </Link>
                ))}
              </nav>
              <ChannelSettingsLink
                to='/settings/support-mailboxes'
                settings='support.mailboxes'
              />
            </>
          }
        />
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
