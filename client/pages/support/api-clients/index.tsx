import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontalIcon, PlusIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';

import { DataTable } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import { ChannelTile } from '../channels/channel-tile.js';
import { ImpactPriorityCard } from '../channels/impact-priority.js';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { useListData } from '#hooks/use-list-data';

import { CompanyLogo } from '../companies/company-logo.js';
import { LoadError } from '../load-error.js';
import { SetupGuide } from '../setup-guide.js';
import { apiSteps } from '../setup-guides.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';
import { SecretField } from './secret-field.js';
import type {
  ApiClient,
  ApiClientsOutletContext,
  IssuedApiClient,
} from './types.js';

type Confirming = {
  readonly kind: 'rotate' | 'revoke' | 'remove';
  readonly client: ApiClient;
};

/**
 * Route `/settings/api-access`: the systems that may call the API for a company. A key is shown once, when it is issued;
 * after that only its first characters and when it was last used.
 */
export default function ApiClientsPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const location = useLocation();
  const navigate = useNavigate();
  const format = useTicketFormat();
  const can = useCan({
    resource: { type: 'settings', id: 'support.apiClients' },
    action: 'update',
  });
  const impact = useCan({
    resource: { type: 'settings', id: 'support.workflows' },
    action: 'read',
  });
  const request = useListData<{ data: ApiClient[] }>('supportApiClients');
  // This application's address with its base path, which the browser's address has and the route's does not: what the
  // guide offers to copy then works as it is.
  const apiBase = `${window.location.origin}${window.location.pathname.slice(
    0,
    Math.max(0, window.location.pathname.indexOf(location.pathname)),
  )}`;
  const [issued, setIssued] = useState<IssuedApiClient | null>(null);
  const [confirming, setConfirming] = useState<Confirming | null>(null);
  const [pending, setPending] = useState(false);

  async function confirm(current: Confirming): Promise<void> {
    setPending(true);
    try {
      const path = `supportApiClients/${encodeURIComponent(current.client.id)}`;
      if (current.kind === 'rotate') {
        const result = await api.request<{ data: IssuedApiClient }>({
          path: `${path}/rotate`,
          method: 'POST',
        });
        setIssued(result.data);
      } else if (current.kind === 'remove') {
        await api.request({ path: `${path}/record`, method: 'DELETE' });
        toaster.show({
          type: 'success',
          title: t('apiClients.removed', { name: current.client.name }),
        });
      } else {
        await api.request({ path, method: 'DELETE' });
        toaster.show({
          type: 'success',
          title: t('apiClients.revoked', { name: current.client.name }),
        });
      }
      setConfirming(null);
    } catch {
      toaster.show({ type: 'error', title: t('supportEdit.saveFailed') });
    } finally {
      setPending(false);
      request.reload();
    }
  }

  const columns: ColumnDef<ApiClient>[] = [
    {
      id: 'name',
      header: t('apiClients.fields.name'),
      cell: ({ row }) => (
        <span className='font-medium'>{row.original.name}</span>
      ),
    },
    {
      id: 'company',
      header: t('apiClients.fields.company'),
      cell: ({ row }) => (
        <span className='inline-flex items-center gap-2'>
          <CompanyLogo
            company={row.original.company}
            size='sm'
            className='size-5 [&_svg]:size-3'
          />
          {row.original.company.name}
        </span>
      ),
    },
    {
      id: 'key',
      header: t('apiClients.fields.key'),
      cell: ({ row }) =>
        row.original.keyStart ? (
          <code className='text-xs'>{row.original.keyStart}…</code>
        ) : (
          '—'
        ),
    },
    {
      id: 'lastUsedAt',
      header: t('apiClients.fields.lastUsedAt'),
      // A revoked access's key is gone and its last use with it: not known, which is not "never used".
      cell: ({ row }) =>
        row.original.revokedAt
          ? '—'
          : row.original.lastUsedAt
            ? format.dateTime(row.original.lastUsedAt)
            : t('apiClients.neverUsed'),
    },
    {
      // So a customer's system that calls and fails is seen here, not only in its own logs.
      id: 'lastRefusal',
      header: t('apiClients.refusal.column'),
      cell: ({ row }) => {
        const refusal = row.original.lastRefusal;
        if (!refusal) return '—';
        const values = {
          operation: t(`apiClients.refusal.operations.${refusal.operation}`, {
            defaultValue: refusal.operation,
          }),
          // A reason with no words of its own is shown as the API answers it, which the caller's log also holds.
          reason: t(`apiClients.refusal.reasons.${refusal.reason}`, {
            defaultValue: refusal.reason,
          }),
          field: refusal.field,
        };
        return (
          <span className='flex flex-col'>
            <span>{format.dateTime(refusal.at)}</span>
            <span className='text-xs text-muted-foreground'>
              {t(
                refusal.field
                  ? 'apiClients.refusal.lineWithField'
                  : 'apiClients.refusal.line',
                values,
              )}
            </span>
          </span>
        );
      },
    },
    {
      id: 'status',
      header: t('apiClients.fields.status'),
      cell: ({ row }) => (
        <StatusBadge tone={row.original.revokedAt ? 'neutral' : 'success'}>
          {t(
            row.original.revokedAt
              ? 'apiClients.status.revoked'
              : 'apiClients.status.active',
          )}
        </StatusBadge>
      ),
    },
    {
      id: 'webhook',
      header: t('apiClients.webhookColumn'),
      cell: ({ row }) => {
        const { webhook } = row.original;
        // Nothing is sent for a revoked access, whatever its webhook was set to.
        if (row.original.revokedAt) return '—';
        if (!webhook) return t('apiClients.webhookNone');
        if (!webhook.enabled) return t('apiClients.webhookOff');
        return (
          <StatusBadge
            tone={
              webhook.lastDelivery?.state === 'failed' ? 'danger' : 'success'
            }
          >
            {t(
              webhook.lastDelivery?.state === 'failed'
                ? 'apiClients.webhookFailing'
                : 'apiClients.webhookOn',
            )}
          </StatusBadge>
        );
      },
    },
    {
      id: 'actions',
      header: () => (
        <span className='sr-only'>{t('apiClients.fields.actions')}</span>
      ),
      cell: ({ row }) =>
        row.original.revokedAt ? (
          // Revoked, there is nothing left to do with it but delete its record.
          can.can ? (
            <div className='flex justify-end'>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant='ghost'
                      size='icon'
                      className='-mr-2'
                      aria-label={t('apiClients.actionsMenu', {
                        name: row.original.name,
                      })}
                    />
                  }
                >
                  <MoreHorizontalIcon />
                </DropdownMenuTrigger>
                <DropdownMenuContent align='end'>
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      variant='destructive'
                      onClick={() =>
                        setConfirming({ kind: 'remove', client: row.original })
                      }
                    >
                      {t('apiClients.remove')}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : null
        ) : (
          <div className='flex justify-end'>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant='ghost'
                    size='icon'
                    className='-mr-2'
                    aria-label={t('apiClients.actionsMenu', {
                      name: row.original.name,
                    })}
                  />
                }
              >
                <MoreHorizontalIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align='end'>
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    onClick={() =>
                      void navigate({
                        pathname: `${row.original.id}/webhook`,
                        search: location.search,
                      })
                    }
                  >
                    {t('apiClients.webhook.menu')}
                  </DropdownMenuItem>
                  {can.can ? (
                    <>
                      <DropdownMenuItem
                        onClick={() =>
                          setConfirming({
                            kind: 'rotate',
                            client: row.original,
                          })
                        }
                      >
                        {t('apiClients.rotate')}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant='destructive'
                        onClick={() =>
                          setConfirming({
                            kind: 'revoke',
                            client: row.original,
                          })
                        }
                      >
                        {t('apiClients.revoke')}
                      </DropdownMenuItem>
                    </>
                  ) : null}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
    },
  ];

  const context: ApiClientsOutletContext = {
    reload: request.reload,
    showSecret: setIssued,
    clients: request.data?.data,
  };
  return (
    <>
      <PageContainer>
        <PageHeader
          compact
          media={<ChannelTile source='api' />}
          title={t('apiClients.title')}
          description={t('apiClients.description')}
          actions={
            can.can ? (
              <Button
                render={
                  <Link to={{ pathname: 'new', search: location.search }} />
                }
                nativeButton={false}
              >
                <PlusIcon data-icon='inline-start' />
                {t('apiClients.add')}
              </Button>
            ) : null
          }
        />
        {/* How the customer's developers use a key, for whoever hands it over; closed until asked for. */}
        <SetupGuide
          standalone
          title={t('setupGuide.api.title')}
          hint={t('setupGuide.api.hint')}
          steps={apiSteps(t, apiBase)}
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
            emptyMessage={t('apiClients.empty')}
          />
        )}
        {/* The priority a ticket created with an `impact` starts with: a setting of this channel, shared with the
            portal, under the workflow settings item. */}
        {impact.can ? <ImpactPriorityCard /> : null}
      </PageContainer>
      <SecretDialog issued={issued} onClose={() => setIssued(null)} />
      <AlertDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open && !pending) setConfirming(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirming
                ? t(`apiClients.confirm.${confirming.kind}Title`, {
                    name: confirming.client.name,
                  })
                : null}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirming
                ? t(`apiClients.confirm.${confirming.kind}Description`)
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              {t('actions.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              variant={
                confirming?.kind === 'rotate' ? 'default' : 'destructive'
              }
              onClick={(event) => {
                event.preventDefault();
                if (confirming) void confirm(confirming);
              }}
            >
              {confirming ? t(`apiClients.${confirming.kind}`) : null}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Outlet context={context} />
    </>
  );
}

/** The one time a key can be read; a repeated request that found the access created has none to show. */
function SecretDialog({
  issued,
  onClose,
}: {
  readonly issued: IssuedApiClient | null;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const secret = issued?.secret ?? null;
  return (
    <Dialog
      open={issued !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('apiClients.secret.title')}</DialogTitle>
          <DialogDescription>
            {secret
              ? t('apiClients.secret.description')
              : t('apiClients.secret.replayed')}
          </DialogDescription>
        </DialogHeader>
        {secret ? (
          <SecretField value={secret} label={t('apiClients.fields.key')} />
        ) : null}
        <DialogFooter>
          <Button onClick={onClose}>{t('apiClients.secret.done')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
