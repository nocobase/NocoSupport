import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { RefreshCwIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';

import { DataTable } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import { useListData } from '#hooks/use-list-data';

import { ChannelSettingsLink } from '../channel-settings-link.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';
import type { FormRequest } from './types.js';
import { useIntakeChanged } from '../live.js';

/** Route `/form-requests`: what the web form brought in, waiting for a person. */
export default function FormRequestsPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const format = useTicketFormat();
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });
  const request = useListData<{ data: FormRequest[]; meta: { total: number } }>(
    `formRequests?page=${pagination.pageIndex + 1}&pageSize=${pagination.pageSize}`,
  );
  // A request coming in, or dealt with elsewhere, shows at once.
  useIntakeChanged('forms', request.reload);
  const columns: ColumnDef<FormRequest>[] = [
    {
      id: 'title',
      header: t('formRequests.subject'),
      cell: ({ row }) => (
        <Link
          className='font-medium hover:text-primary'
          to={{ pathname: row.original.id, search: location.search }}
        >
          {row.original.title}
        </Link>
      ),
    },
    {
      id: 'from',
      header: t('formRequests.from'),
      cell: ({ row }) => `${row.original.name} <${row.original.email}>`,
    },
    {
      id: 'company',
      header: t('formRequests.company'),
      cell: ({ row }) => row.original.company ?? '—',
    },
    {
      id: 'createdAt',
      header: t('formRequests.received'),
      cell: ({ row }) => format.dateTime(row.original.createdAt),
    },
  ];
  return (
    <>
      <PageContainer>
        <PageHeader
          title={t('formRequests.title')}
          description={t('formRequests.description')}
          actions={
            <>
              <Button variant='outline' onClick={request.reload}>
                <RefreshCwIcon data-icon='inline-start' />
                {t('formRequests.refresh')}
              </Button>
              <ChannelSettingsLink
                to='/settings/web-form'
                settings='support.webForm'
              />
            </>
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
            emptyMessage={t('formRequests.empty')}
            // The page's own list, ruled as the mail list and a channel's groups are.
            variant='ruled'
          />
        )}
      </PageContainer>
      <Outlet
        context={{
          reload: () => {
            setPagination((current) => ({ ...current, pageIndex: 0 }));
            request.reload();
          },
        }}
      />
    </>
  );
}
