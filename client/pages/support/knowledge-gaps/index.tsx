import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { type ReactElement, useState } from 'react';
import { Link, Outlet } from 'react-router';

import { DataTable } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import { Button } from '#components/ui/button';
import { PageHeader } from '#components/page-header';
import { announceDataChange } from '#hooks/use-data-changes';
import { useListData } from '#hooks/use-list-data';

import { LoadError } from '../load-error.js';
import { settingsPage } from '../settings-layout.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';
import { AdviceSummary } from './advice.js';
import type { KnowledgeGap } from './types.js';

/**
 * Route `/knowledge-gaps`: what a draft could not answer from the knowledge base, for a person to write down; an entry
 * of its own under Knowledge base, with the count of open gaps beside it (`useKnowledgeGapsBadge`). Each gap says in a
 * line where its answer belongs, once someone has asked (`AdviceSummary`), and opens in a drawer with the whole advice
 * (`./advice.tsx`).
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
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });
  const request = useListData<{
    data: KnowledgeGap[];
    meta: { total: number };
  }>(
    `supportKnowledgeGaps?page=${pagination.pageIndex + 1}&pageSize=${pagination.pageSize}`,
  );
  const resolve = async (id: string): Promise<void> => {
    try {
      await api.request({
        path: `supportKnowledgeGaps/${encodeURIComponent(id)}/resolve`,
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
        <Link
          className='whitespace-normal hover:text-primary'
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
        ) : (
          <Link
            className='text-muted-foreground hover:text-primary'
            to={encodeURIComponent(row.original.id)}
          >
            {t('knowledgeGaps.noAdviceYet')}
          </Link>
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
    {
      id: 'createdAt',
      header: t('knowledgeGaps.createdAt'),
      cell: ({ row }) => format.dateTime(row.original.createdAt),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) =>
        edit.can ? (
          <Button
            variant='outline'
            size='sm'
            onClick={() => void resolve(row.original.id)}
          >
            {t('knowledgeGaps.resolve')}
          </Button>
        ) : null,
    },
  ];
  return (
    <PageContainer className={settingsPage}>
      <PageHeader
        title={t('navigation.knowledgeGaps')}
        description={t('knowledgeGaps.description')}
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
          emptyMessage={t('knowledgeGaps.empty')}
          // Nothing here is selected: the pager says nothing of a selection.
          showSelectedCount={false}
          // On a phone each gap is a card rather than a table squeezed to a word a line: the question, where its
          // answer belongs (or that no one has asked yet), then its ticket and when it was found, with Resolve.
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
                {/* Named, as the table's column title names it from md up: there is none here. */}
                <span className='flex min-w-0 gap-1.5 text-xs text-muted-foreground'>
                  <span className='shrink-0 font-medium text-foreground'>
                    {t('knowledgeGaps.advice')}
                  </span>
                  <span className='min-w-0'>
                    {gap.advice ? (
                      <AdviceSummary advice={gap.advice} />
                    ) : (
                      t('knowledgeGaps.noAdviceYet')
                    )}
                  </span>
                </span>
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
                  <span className='ml-auto shrink-0'>{card.actions}</span>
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
