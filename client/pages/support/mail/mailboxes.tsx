import { useMailReason } from './use-mail-reason.js';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { Link, Outlet, useLocation } from 'react-router';
import { PlusIcon, RefreshCwIcon } from 'lucide-react';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RecordLink } from '#components/record-link';
import { DataTable } from '#components/data-table';
import { Button } from '#components/ui/button';
import { Badge } from '#components/ui/badge';
import { useListData } from '#hooks/use-list-data';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import type { Mailbox } from './types.js';
export default function MailboxesPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const mailReason = useMailReason();
  const can = useCan({
    resource: { type: 'settings', id: 'support.mailboxes' },
    action: 'update',
  });
  const request = useListData<{ data: Mailbox[] }>('supportMailboxes');
  const editPath = (mailbox: Mailbox) => ({
    pathname: `${encodeURIComponent(mailbox.id)}/edit`,
    search: location.search,
  });
  const columns: ColumnDef<Mailbox>[] = [
    {
      id: 'name',
      header: t('mail.displayName'),
      cell: ({ row }) =>
        can.can ? (
          // Stretched over its row, so the whole row is the link and opens in a new tab like any other.
          <RecordLink
            to={editPath(row.original)}
            className='after:absolute after:inset-0 hover:no-underline'
          >
            {row.original.displayName}
          </RecordLink>
        ) : (
          row.original.displayName
        ),
    },
    { accessorKey: 'address', header: t('mail.address') },
    {
      id: 'enabled',
      header: t('mail.status'),
      cell: ({ row }) => (
        <Badge variant='outline'>
          {t(row.original.enabled ? 'mail.enabled' : 'mail.disabled')}
        </Badge>
      ),
    },
    {
      id: 'acknowledge',
      header: t('mail.acknowledge'),
      cell: ({ row }) =>
        t(row.original.acknowledge ? 'support.yes' : 'support.no'),
    },
    {
      id: 'syncError',
      header: t('mail.sync'),
      cell: ({ row }) =>
        row.original.syncError
          ? mailReason(row.original.syncError)
          : t('mail.pollHint'),
    },
  ];
  return (
    <>
      <PageContainer>
        <PageHeader
          title={t('mail.mailboxes')}
          description={t('mail.description')}
          actions={
            <>
              <Button variant='outline' onClick={request.reload}>
                <RefreshCwIcon data-icon='inline-start' />
                {t('mail.refresh')}
              </Button>
              {can.can ? (
                <Button
                  render={
                    <Link to={{ pathname: 'new', search: location.search }} />
                  }
                  nativeButton={false}
                >
                  <PlusIcon data-icon='inline-start' />
                  {t('mail.addMailbox')}
                </Button>
              ) : null}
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
            pagination={false}
            emptyMessage={t('mail.noMailboxes')}
            getRowProps={() => ({ className: 'relative' })}
          />
        )}
      </PageContainer>
      <Outlet context={{ reload: request.reload }} />
    </>
  );
}
