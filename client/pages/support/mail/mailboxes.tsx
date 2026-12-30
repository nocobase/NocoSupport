import { useMailReason } from './use-mail-reason.js';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { PlusIcon } from 'lucide-react';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RecordLink } from '#components/record-link';
import { DataTable } from '#components/data-table';
import { RowActions } from '#components/row-actions';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { StatusBadge } from '#components/status-badge';
import { useListData } from '#hooks/use-list-data';
import { ChannelTile } from '../channels/channel-tile.js';
import { SETTINGS_IN_DRAWER } from '../channel-settings-drawer.js';
import { reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import type { Mailbox } from './types.js';
export default function MailboxesPage({
  inDrawer = false,
}: {
  /** Shown in a drawer over pending mail (`ChannelSettingsDrawer`). */
  readonly inDrawer?: boolean;
} = {}) {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const mailReason = useMailReason();
  const can = useCan({
    resource: { type: 'resource', id: 'support.mailboxes' },
    action: 'update',
  });
  const request = useListData<{ data: Mailbox[] }>('supportMailboxes');
  const api = useApiClient();
  const toaster = useToaster();
  // The mailbox whose deletion is being confirmed, and why the server refused it, shown in the dialog.
  const [deleting, setDeleting] = useState<Mailbox | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();
  async function remove(mailbox: Mailbox): Promise<void> {
    setBusy(true);
    setDeleteError(undefined);
    try {
      await api.request({
        path: `supportMailboxes/${encodeURIComponent(mailbox.id)}`,
        method: 'DELETE',
      });
      setDeleting(null);
      toaster.show({ type: 'success', title: t('mail.deleted') });
      request.reload();
    } catch (error: unknown) {
      const reason = reasonOf(error);
      setDeleteError(
        reason === 'MAILBOX_IN_USE'
          ? t('mail.deleteInUse')
          : reason === 'MAILBOX_WEB_FORM'
            ? t('mail.deleteWebForm')
            : statusOf(error) === 403
              ? t('support.saveError.forbidden')
              : t('mail.deleteFailed'),
      );
    } finally {
      setBusy(false);
    }
  }
  // No refresh button: mail is checked every minute, so whether a mailbox's check failed is read again at that pace,
  // and at once when the page is looked at again.
  const { reload } = request;
  useEffect(() => {
    const again = () => {
      if (document.visibilityState === 'visible') reload();
    };
    const timer = setInterval(again, 60_000);
    document.addEventListener('visibilitychange', again);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', again);
    };
  }, [reload]);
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
      cell: ({ row }) =>
        // As every status in the lists reads: green while it works, grey while it is off.
        row.original.demo ? (
          <StatusBadge tone='info'>{t('mail.demo')}</StatusBadge>
        ) : (
          <StatusBadge tone={row.original.enabled ? 'success' : 'neutral'}>
            {t(row.original.enabled ? 'mail.enabled' : 'mail.disabled')}
          </StatusBadge>
        ),
    },
    {
      id: 'acknowledge',
      header: t('mail.acknowledge'),
      // Said as what happens, not yes or no.
      cell: ({ row }) =>
        t(row.original.acknowledge ? 'mail.ackOn' : 'mail.ackOff'),
    },
    {
      id: 'syncError',
      header: t('mail.sync'),
      cell: ({ row }) =>
        row.original.demo
          ? t('mail.demoNoMail')
          : row.original.syncError
            ? mailReason(row.original.syncError)
            : t('mail.pollHint'),
    },
    // Its record of taking mail in and sending it, for anyone who may see the mailboxes; removing one, for who may
    // change them.
    ...[
      {
        id: 'actions',
        meta: { className: 'w-px whitespace-nowrap' },
        header: () => (
          <span className='sr-only'>{t('support.actions.label')}</span>
        ),
        // Above the name's link, which is stretched over the row.
        cell: ({ row }) => (
          <div className='relative z-10 flex justify-end'>
            <RowActions
              label={t('support.actions.more', {
                name: row.original.displayName,
              })}
              actions={[
                {
                  key: 'log',
                  label: t('mail.log.title'),
                  onClick: () =>
                    void navigate({
                      pathname: `${encodeURIComponent(row.original.id)}/log`,
                      search: location.search,
                    }),
                },
                ...(can.can
                  ? [
                      {
                        key: 'delete',
                        label: t('mail.deleteMailbox'),
                        destructive: true,
                        onClick: () => {
                          setDeleteError(undefined);
                          setDeleting(row.original);
                        },
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        ),
      } satisfies ColumnDef<Mailbox>,
    ],
  ];
  return (
    <>
      <PageContainer className={inDrawer ? SETTINGS_IN_DRAWER : undefined}>
        <PageHeader
          compact
          media={<ChannelTile source='email' />}
          title={t('mail.mailboxes')}
          description={t('mail.description')}
          actions={
            <>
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
            placeholder={{ density: inDrawer ? 'inline' : 'page' }}
            getRowProps={() => ({ className: 'relative' })}
          />
        )}
      </PageContainer>
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setDeleting(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('mail.deleteTitle', { name: deleting?.displayName ?? '' })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('mail.deleteHint')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError ? (
            <p role='alert' className='text-sm text-destructive'>
              {deleteError}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t('actions.cancel')}
            </AlertDialogCancel>
            <Button
              variant='destructive'
              disabled={busy}
              focusableWhenDisabled
              onClick={() => {
                if (deleting) void remove(deleting);
              }}
            >
              {busy ? <Spinner data-icon='inline-start' /> : null}
              {t('mail.deleteMailbox')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Outlet context={{ reload: request.reload }} />
    </>
  );
}
