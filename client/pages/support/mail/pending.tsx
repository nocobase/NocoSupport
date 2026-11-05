import { useMailReason } from './use-mail-reason.js';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { RefreshCwIcon } from 'lucide-react';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { DataTable } from '#components/data-table';
import { Button } from '#components/ui/button';
import { useListData } from '#hooks/use-list-data';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import type { PendingMail } from './types.js';
export default function PendingMailPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const mailReason = useMailReason();
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });
  const request = useListData<{ data: PendingMail[]; meta: { total: number } }>(
    `pendingMail?page=${pagination.pageIndex + 1}&pageSize=${pagination.pageSize}`,
  );
  const columns: ColumnDef<PendingMail>[] = [
    {
      id: 'subject',
      header: t('mail.subject'),
      cell: ({ row }) => (
        <Link
          className='font-medium hover:underline'
          to={{ pathname: row.original.id, search: location.search }}
        >
          {row.original.subject || t('mail.noSubject')}
        </Link>
      ),
    },
    {
      id: 'from',
      header: t('mail.from'),
      cell: ({ row }) => row.original.from?.address ?? t('mail.noSender'),
    },
    {
      id: 'reason',
      header: t('mail.reason'),
      cell: ({ row }) => mailReason(row.original.reason),
    },
  ];
  return (
    <>
      <PageContainer>
        <PageHeader
          title={t('mail.pending')}
          description={t('mail.pendingHint')}
          actions={
            <Button variant='outline' onClick={request.reload}>
              <RefreshCwIcon data-icon='inline-start' />
              {t('mail.refresh')}
            </Button>
          }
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
            emptyMessage={t('mail.noPending')}
          />
        )}
      </PageContainer>
      <Outlet
        context={{
          reload: () => {
            setPagination((p) => ({ ...p, pageIndex: 0 }));
            request.reload();
          },
        }}
      />
    </>
  );
}
