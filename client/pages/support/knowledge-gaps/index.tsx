import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { type ReactElement, useState } from 'react';
import { Link, Outlet, useSearchParams } from 'react-router';
import { CircleCheck, CircleHelp, RotateCcw, SparklesIcon } from 'lucide-react';
import { cn } from 'cn';

import { DataTable } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { announceDataChange } from '#hooks/use-data-changes';
import { useListData } from '#hooks/use-list-data';

import { LoadError } from '../load-error.js';
import { SectionHeader } from '../section-header.js';
import { settingsPage } from '../settings-layout.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';
import { AdviceSummary } from './advice.js';
import type { KnowledgeGap } from './types.js';

/**
 * Route `/knowledge-gaps`: what a draft could not answer from the knowledge base, for a person to write down; an entry
 * of its own under Knowledge base, with the count of open gaps beside it (`useNavigationCounts`). Each gap says in a
 * line where its answer belongs, once someone has asked (`AdviceSummary`), and opens in a drawer with the whole advice
 * (`./advice.tsx`). Two tabs, each counted (2026-11-30): the open ones, and with `?status=resolved` the resolved ones,
 * saying who resolved each and when, with nothing to resolve.
 */
export default function KnowledgeGapsPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const edit = useCan({
    resource: { type: 'kb', id: 'kb.knowledge' },
    action: 'edit.all',
  });
  // Two tabs, as the knowledge base's pages have them: what is still open, and what someone resolved, with who and when.
  const [searchParams] = useSearchParams();
  const status =
    searchParams.get('status') === 'resolved' ? 'resolved' : 'open';
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });
  // A tab starts at its first page.
  const [shownStatus, setShownStatus] = useState(status);
  if (shownStatus !== status) {
    setShownStatus(status);
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  }
  const request = useListData<{
    data: KnowledgeGap[];
    meta: { total: number; counts?: { open: number; resolved: number } };
  }>(
    `supportKnowledgeGaps?status=${status}&page=${pagination.pageIndex + 1}&pageSize=${pagination.pageSize}`,
    // The tabs' counts come with the list: kept while another tab or page is read, so they do not blink out.
    true,
  );
  const counts = request.data?.meta.counts;
  // The gaps whose advice is being asked for from the list, each until it answers.
  const [advising, setAdvising] = useState<ReadonlySet<string>>(new Set());
  const advise = async (id: string): Promise<void> => {
    setAdvising((current) => new Set(current).add(id));
    try {
      await api.request({
        path: `supportKnowledgeGaps/${encodeURIComponent(id)}/advice`,
        method: 'POST',
      });
      request.reload();
    } catch {
      toaster.show({
        type: 'error',
        title: t('knowledgeGaps.refusals.failed'),
      });
    } finally {
      setAdvising((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  };
  // Resolved, or put back among the open ones from the Resolved tab.
  const resolve = async (
    id: string,
    action: 'resolve' | 'reopen' = 'resolve',
  ): Promise<void> => {
    try {
      await api.request({
        path: `supportKnowledgeGaps/${encodeURIComponent(id)}/${action}`,
        method: 'POST',
      });
      request.reload();
      // The Knowledge gaps tab counts what is still open.
      announceDataChange({ scopes: ['knowledgeGaps'] });
    } catch {
      toaster.show({ type: 'error', title: t('knowledgeGaps.resolveFailed') });
    }
  };
  const columns: ColumnDef<KnowledgeGap>[] = [
    {
      id: 'question',
      header: t('knowledgeGaps.question'),
      cell: ({ row }) => (
        // The question leads its row, a little heavier than what is said of it.
        <Link
          className='font-medium whitespace-normal hover:text-primary'
          to={encodeURIComponent(row.original.id)}
        >
          {row.original.question}
        </Link>
      ),
    },
    {
      id: 'advice',
      header: t('knowledgeGaps.advice'),
      cell: ({ row }) =>
        row.original.advice ? (
          <span className='whitespace-normal'>
            <AdviceSummary advice={row.original.advice} />
          </span>
        ) : edit.can &&
          row.original.status === 'open' &&
          !row.original.ticketHidden ? (
          // Asked for here, on the row, by whoever may act on it; nothing asks by itself (decided 2026-11-30).
          advising.has(row.original.id) ? (
            <span className='flex items-center gap-1.5 text-muted-foreground'>
              <Spinner />
              {t('knowledgeGaps.advisingShort')}
            </span>
          ) : (
            <Button
              variant='link'
              size='sm'
              className='h-auto px-0 text-muted-foreground no-underline hover:text-primary hover:no-underline'
              onClick={() => void advise(row.original.id)}
            >
              <SparklesIcon data-icon='inline-start' className='text-primary' />
              {t('knowledgeGaps.advise')}
            </Button>
          )
        ) : (
          <span className='text-muted-foreground'>
            {t('knowledgeGaps.noAdviceYet')}
          </span>
        ),
    },
    {
      id: 'ticket',
      header: t('knowledgeGaps.ticket'),
      cell: ({ row }) => {
        const { ticket } = row.original;
        if (!ticket) return '—';
        return (
          <Link
            className='hover:text-primary'
            to={`/tickets/everything/${ticket.id}`}
          >
            {format.number(ticket.number)}
          </Link>
        );
      },
    },
    status === 'resolved'
      ? {
          id: 'resolved',
          header: t('knowledgeGaps.resolvedAt'),
          cell: ({ row }) =>
            row.original.resolvedAt
              ? row.original.resolvedBy
                ? t('knowledgeGaps.resolvedBy', {
                    name: row.original.resolvedBy.name,
                    time: format.dateTime(row.original.resolvedAt),
                  })
                : format.dateTime(row.original.resolvedAt)
              : '—',
        }
      : {
          id: 'createdAt',
          header: t('knowledgeGaps.createdAt'),
          cell: ({ row }) => format.dateTime(row.original.createdAt),
        },
    {
      id: 'actions',
      header: () => (
        <span className='sr-only'>{t('support.actions.label')}</span>
      ),
      meta: { className: 'w-px whitespace-nowrap' },
      // A quiet check at the row's end, named by its tooltip, as the other rows' icons are: a bordered button on
      // every row outweighed the question it answers.
      cell: ({ row }) => {
        if (!edit.can) return null;
        const open = row.original.status === 'open';
        const label = t(
          open ? 'knowledgeGaps.resolve' : 'knowledgeGaps.reopen',
        );
        return (
          <Tooltip>
            <TooltipTrigger
              render={
                // ui-component-exception: The row's only action, a quiet icon by the page's design; RowActions draws an action outside its menu as a text-sized button followed by room for a menu this page never has, which doubles the column.
                <Button
                  variant='ghost'
                  size='icon-sm'
                  className={cn(
                    'text-muted-foreground',
                    open && 'hover:text-(--status-success)',
                  )}
                  aria-label={label}
                  onClick={() =>
                    void resolve(row.original.id, open ? 'resolve' : 'reopen')
                  }
                />
              }
            >
              {open ? <CircleCheck /> : <RotateCcw />}
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        );
      },
    },
  ];
  return (
    <PageContainer className={settingsPage}>
      <SectionHeader
        title={t('navigation.knowledgeGaps')}
        description={t('knowledgeGaps.description')}
        current={status}
        tabs={[
          {
            key: 'open',
            to: '/knowledge-gaps',
            icon: CircleHelp,
            iconClassName: 'text-(--status-warning)',
            label: t('knowledgeGaps.tabs.open'),
            count: counts?.open,
          },
          {
            key: 'resolved',
            to: '/knowledge-gaps?status=resolved',
            icon: CircleCheck,
            iconClassName: 'text-(--status-success)',
            label: t('knowledgeGaps.tabs.resolved'),
            count: counts?.resolved,
          },
        ]}
      />
      {request.error ? (
        <LoadError error={request.error} onRetry={request.reload} />
      ) : request.loading ? (
        <TableSkeleton />
      ) : (
        <DataTable
          columns={columns}
          data={request.data?.data ?? []}
          manualPagination
          rowCount={request.data?.meta.total ?? 0}
          paginationState={pagination}
          onPaginationChange={setPagination}
          pageSizeOptions={[20, 50, 100]}
          emptyMessage={t(
            status === 'resolved'
              ? 'knowledgeGaps.emptyResolved'
              : 'knowledgeGaps.empty',
          )}
          placeholder={{ density: 'inline' }}
          // Nothing here is selected: the pager says nothing of a selection.
          showSelectedCount={false}
          // On a phone each gap is a card rather than a table squeezed to a word a line: the question, then its ticket
          // and when it was found, with Resolve. The advice is left to the drawer there (2026-11-30).
          renderCard={(row, card) => {
            const gap = row.original;
            return (
              <div className='flex flex-col gap-1.5 rounded-lg border bg-card px-4 py-3 text-sm'>
                <Link
                  className='line-clamp-3 font-medium hover:text-primary'
                  to={encodeURIComponent(gap.id)}
                >
                  {gap.question}
                </Link>
                <div className='flex min-w-0 items-center gap-2 text-xs text-muted-foreground'>
                  {gap.ticket ? (
                    <Link
                      className='shrink-0 tabular-nums hover:text-primary'
                      to={`/tickets/everything/${gap.ticket.id}`}
                    >
                      {format.number(gap.ticket.number)}
                    </Link>
                  ) : null}
                  <span className='truncate'>
                    {format.dateTime(gap.createdAt)}
                  </span>
                  {/* The icon button is taller than the line: pulled into it, so the card stays close around its text. */}
                  <span className='-my-1.5 -mr-2 ml-auto shrink-0'>
                    {card.actions}
                  </span>
                </div>
              </div>
            );
          }}
        />
      )}
      <Outlet context={{ reload: request.reload }} />
    </PageContainer>
  );
}
