import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { DataTable } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RouteChildPage } from '#components/route-child-page';
import { Button } from '#components/ui/button';
import { useListData } from '#hooks/use-list-data';
import { DeleteDialog, type DeleteTarget } from '../delete-dialog.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import type { MailServer } from './types.js';

/** `/settings/support-mailboxes/servers`: the IMAP/SMTP servers mailboxes connect through. */
export default function MailServersPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const request = useListData<{ data: MailServer[] }>('supportMailServers');
  const [deleting, setDeleting] = useState(false);
  const [target, setTarget] = useState<DeleteTarget | null>(null);
  const columns: ColumnDef<MailServer>[] = [
    {
      id: 'name',
      header: t('mail.serverName'),
      cell: ({ row }) => (
        <Link
          className='font-medium hover:underline'
          to={{
            pathname: `${row.original.id}/edit`,
            search: location.search,
          }}
        >
          {row.original.name}
        </Link>
      ),
    },
    {
      id: 'imap',
      header: t('mail.imapHost'),
      cell: ({ row }) => `${row.original.imapHost}:${row.original.imapPort}`,
    },
    {
      id: 'smtp',
      header: t('mail.smtpHost'),
      cell: ({ row }) => `${row.original.smtpHost}:${row.original.smtpPort}`,
    },
    {
      id: 'actions',
      header: () => (
        <span className='sr-only'>{t('support.actions.delete')}</span>
      ),
      cell: ({ row }) => (
        <Button
          variant='ghost'
          size='icon'
          aria-label={t('support.actions.delete')}
          onClick={() => {
            setTarget({
              name: row.original.name,
              path: `supportMailServers/${row.original.id}`,
            });
            setDeleting(true);
          }}
        >
          <Trash2Icon />
        </Button>
      ),
    },
  ];
  return (
    <RouteChildPage>
      <PageContainer>
        <PageHeader
          title={t('mail.servers')}
          description={t('mail.serversHint')}
          actions={
            <Button
              render={
                <Link to={{ pathname: 'new', search: location.search }} />
              }
              nativeButton={false}
            >
              <PlusIcon data-icon='inline-start' />
              {t('mail.addServer')}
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
            pagination={false}
            emptyMessage={t('mail.noServers')}
          />
        )}
      </PageContainer>
      <DeleteDialog
        open={deleting}
        onOpenChange={setDeleting}
        target={target}
        title={(name) => t('mail.deleteServerTitle', { name })}
        description={t('mail.deleteServerDescription')}
        success={(name) => t('mail.serverDeleted', { name })}
        refusals={{ MAIL_SERVER_IN_USE: t('mail.reasons.MAIL_SERVER_IN_USE') }}
        onDeleted={() => {
          setDeleting(false);
          request.reload();
        }}
        onUncertain={request.reload}
      />
      <Outlet context={{ reload: request.reload }} />
    </RouteChildPage>
  );
}
