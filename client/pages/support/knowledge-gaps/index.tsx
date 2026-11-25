import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { type ReactElement, useState } from 'react';
import { Link } from 'react-router';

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

/** One row of `GET /supportKnowledgeGaps`. */
interface KnowledgeGap {
  readonly id: string;
  readonly question: string;
  readonly ticket: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
  } | null;
  readonly createdAt: string;
}

/**
 * Route `/knowledge-gaps`: what a draft could not answer from the knowledge base, for a person to write down; an entry
 * of its own under Knowledge base, with the count of open gaps beside it (`useKnowledgeGapsBadge`).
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
        <span className='whitespace-normal'>{row.original.question}</span>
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
        />
      )}
    </PageContainer>
  );
}
