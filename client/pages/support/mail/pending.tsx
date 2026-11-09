import { useTranslation } from '@nocobase/i18n/client';
import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { MailIcon } from 'lucide-react';
import { type ReactElement, useEffect, useState } from 'react';
import { Outlet, useLocation, useSearchParams } from 'react-router';

import { DataTablePagination } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import { Spinner } from '#components/ui/spinner';
import { Tabs, TabsList, TabsTrigger } from '#components/ui/tabs';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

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
import { FilterSelect } from '../tickets/filter-select.js';
import { Button } from '#components/ui/button';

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
  ignored: ['MAIL_FILTERED', 'manual'],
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
  const filtered = Boolean(mailboxId || reason);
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

  // The filters' row: which support mailbox, and the reason (or how it was handled) the view knows.
  const filters = (
    <div className='flex flex-wrap items-center gap-2'>
      <FilterSelect
        value={mailboxId}
        allLabel={t('mail.allMailboxes')}
        groups={[
          {
            options: (mailboxes.data?.data ?? []).map((m) => ({
              value: m.id,
              label: m.displayName
                ? `${m.displayName} <${m.address}>`
                : m.address,
            })),
          },
        ]}
        onChange={(value) => setFilter('mailbox', value)}
        aria-label={t('mail.filterMailbox')}
        className='w-full sm:w-64'
      />
      <FilterSelect
        value={reason}
        allLabel={t(
          view === 'processed' ? 'mail.allHandling' : 'mail.allReasons',
        )}
        groups={[
          {
            options: reasonOptions.map((value) => ({
              value,
              label: reasonLabel(value),
            })),
          },
        ]}
        onChange={(value) => setFilter('reason', value)}
        aria-label={t(
          view === 'processed' ? 'mail.filterHandling' : 'mail.filterReason',
        )}
        className='w-full sm:w-56'
      />
      {filtered ? (
        <Button
          type='button'
          variant='ghost'
          size='sm'
          onClick={() => {
            setPagination((p) => ({ ...p, pageIndex: 0 }));
            setParams(
              (old) => {
                const result = new URLSearchParams(old);
                result.delete('mailbox');
                result.delete('reason');
                return result;
              },
              { replace: true },
            );
          }}
        >
          {t('mail.clearFilters')}
        </Button>
      ) : null}
    </div>
  );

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
                // Processed mail is in its ticket now: the row opens that.
                to={
                  view !== 'processed'
                    ? open(mail.id)
                    : mail.ticket
                      ? `/tickets/all/${encodeURIComponent(mail.ticket.id)}`
                      : null
                }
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
          // Beside the page's name: which mail.
          actions={
            <>
              {request.loading && rows !== undefined ? (
                <Spinner className='text-muted-foreground' />
              ) : null}
              {/* A segmented switch between the lists, as the views of a page. */}
              <Tabs
                value={view}
                onValueChange={(chosen) => {
                  const value = String(chosen);
                  if (
                    value !== 'pending' &&
                    value !== 'ignored' &&
                    value !== 'processed'
                  )
                    return;
                  setPagination((p) => ({ ...p, pageIndex: 0 }));
                  setParams(
                    (old) => {
                      const result = new URLSearchParams(old);
                      if (value === 'pending') result.delete('view');
                      else result.set('view', value);
                      // A reason belongs to its view; the mailbox holds across them.
                      result.delete('reason');
                      return result;
                    },
                    { replace: true },
                  );
                }}
              >
                <TabsList aria-label={t('mail.pendingView')}>
                  <TabsTrigger value='pending'>
                    {t('mail.pendingTab')}
                  </TabsTrigger>
                  <TabsTrigger value='processed'>
                    {t('mail.processedTab')}
                  </TabsTrigger>
                  <TabsTrigger value='ignored'>
                    {t('mail.ignoredTab')}
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </>
          }
        />
        <div className='flex flex-col gap-4'>
          {filters}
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
