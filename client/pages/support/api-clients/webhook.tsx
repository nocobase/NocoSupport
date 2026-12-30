import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { RefreshCwIcon } from 'lucide-react';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { useOutletContext, useParams } from 'react-router';

import { DataTable } from '#components/data-table';
import { FeedbackForm } from '#components/feedback-form';
import { RouteDialog } from '#components/route-dialog';
import { RowActions } from '#components/row-actions';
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
import { Checkbox } from '#components/ui/checkbox';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';
import { useRouteOverlay } from '#components/use-route-overlay';
import { useListData } from '#hooks/use-list-data';

import { reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';
import { SecretField } from './secret-field.js';
import {
  WEBHOOK_EVENTS,
  type ApiClient,
  type ApiClientsOutletContext,
  type IssuedApiClient,
  type WebhookDelivery,
  type WebhookEvent,
} from './types.js';
import { FormFailure } from '../form-failure.js';

const FORM_ID = 'api-client-webhook-form';

const EVENT_NAMES: Readonly<Record<string, string>> = {
  'ticket.created': 'apiClients.webhook.eventNames.ticketCreated',
  'ticket.statusChanged': 'apiClients.webhook.eventNames.ticketStatusChanged',
  'message.created': 'apiClients.webhook.eventNames.messageCreated',
  ping: 'apiClients.webhook.eventNames.ping',
};

/** How a delivery's state reads at a glance: what arrived, what failed, and what is still on its way or was dropped. */
const DELIVERY_TONE: Readonly<
  Record<WebhookDelivery['state'], 'neutral' | 'info' | 'success' | 'danger'>
> = {
  pending: 'neutral',
  delivering: 'info',
  delivered: 'success',
  failed: 'danger',
  cancelled: 'neutral',
};

const ERROR_KEYS = new Set([
  'TARGET_BLOCKED',
  'TIMEOUT',
  'CONNECTION_FAILED',
  'BAD_STATUS',
  'NOT_CONFIGURED',
  'SECRET_UNAVAILABLE',
]);

/** Route `/settings/api-access/:clientId/webhook`: where this access is told about changes, and what was sent. */
export default function ApiClientWebhookPage(): ReactElement {
  const { t } = useTranslation();
  const { clientId = '' } = useParams();
  const { clients, reload } = useOutletContext<ApiClientsOutletContext>();
  const client = clients?.find(({ id }) => id === clientId);
  const busyRef = useRef(false);
  return (
    <RouteDialog
      title={
        client
          ? t('apiClients.webhook.title', { name: client.name })
          : t('apiClients.webhook.menu')
      }
      className='sm:max-w-3xl'
      // A new secret shows here once: the dialog stays until the save answered.
      beforeClose={() => !busyRef.current}
      footer={<CloseButton />}
    >
      {client ? (
        <WebhookPanel
          client={client}
          onBusy={(busy) => {
            busyRef.current = busy;
          }}
        />
      ) : clients ? (
        <LoadError error={undefined} notFound onRetry={reload} />
      ) : (
        <TableSkeleton />
      )}
    </RouteDialog>
  );
}

function CloseButton(): ReactElement {
  const { t } = useTranslation();
  const { close } = useRouteOverlay();
  return (
    <Button type='button' variant='outline' onClick={() => void close()}>
      {t('actions.close')}
    </Button>
  );
}

function WebhookPanel({
  client,
  onBusy,
}: {
  readonly client: ApiClient;
  readonly onBusy: (busy: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { reload } = useOutletContext<ApiClientsOutletContext>();
  const can = useCan({
    resource: { type: 'resource', id: 'support.apiClients' },
    action: 'update',
  });
  const editable = can.can && !client.revokedAt;
  const path = `supportApiClients/${encodeURIComponent(client.id)}`;
  const [url, setUrl] = useState(client.webhook?.url ?? '');
  const [events, setEvents] = useState<readonly WebhookEvent[]>(
    client.webhook?.events ?? WEBHOOK_EVENTS,
  );
  const [enabled, setEnabled] = useState(client.webhook?.enabled ?? true);
  // What is saved, as the form compares it with its fields: the events in their list's order, so ticking one off and
  // on again changes nothing.
  const ordered = (chosen: readonly WebhookEvent[]): WebhookEvent[] =>
    WEBHOOK_EVENTS.filter((event) => chosen.includes(event));
  const [saved, setSaved] = useState(() => ({
    url: client.webhook?.url ?? '',
    events: ordered(client.webhook?.events ?? WEBHOOK_EVENTS),
    enabled: client.webhook?.enabled ?? true,
  }));
  const [errors, setErrors] = useState<{
    url?: string;
    events?: string;
    root?: string;
  }>({});
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const markBusy = (value: boolean): void => {
    setBusy(value);
    onBusy(value);
  };
  const [confirming, setConfirming] = useState<'rotate' | 'remove' | null>(
    null,
  );
  const [logRevision, setLogRevision] = useState(0);

  async function save(): Promise<void> {
    const next = {
      url: url.trim() ? undefined : t('apiClients.webhook.urlRequired'),
      events: events.length
        ? undefined
        : t('apiClients.webhook.eventsRequired'),
    };
    if (next.url || next.events) {
      setErrors(next);
      return;
    }
    setErrors({});
    markBusy(true);
    try {
      const result = await api.request<{ data: IssuedApiClient }>({
        path: `${path}/webhook`,
        method: 'PUT',
        json: { url: url.trim(), events, enabled },
      });
      if (result.data.secret) setSecret(result.data.secret);
      toaster.show({ type: 'success', title: t('apiClients.webhook.saved') });
      // Saved: closing the dialog does not ask to discard it.
      setSaved({ url: url.trim(), events: ordered(events), enabled });
      reload();
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      if (reason === 'WEBHOOK_URL_INVALID')
        setErrors({ url: t('apiClients.webhook.urlInvalid') });
      else
        setErrors({
          root:
            reason === 'WEBHOOK_SECRETS_NOT_CONFIGURED'
              ? t('apiClients.webhook.secretsNotConfigured')
              : statusOf(failure) === 403
                ? t('support.saveError.forbidden')
                : t('supportEdit.saveFailed'),
        });
    } finally {
      markBusy(false);
    }
  }

  async function sendTest(): Promise<void> {
    markBusy(true);
    try {
      const { data } = await api.request<{
        data: {
          delivered: boolean;
          statusCode: number | null;
          error: string | null;
        };
      }>({ path: `${path}/webhook/test`, method: 'POST' });
      toaster.show(
        data.delivered
          ? {
              type: 'success',
              title: t('apiClients.webhook.testOk', {
                status: data.statusCode,
              }),
            }
          : {
              type: 'error',
              title: t('apiClients.webhook.testFailed', {
                reason: data.error
                  ? errorText(t, data.error, data.statusCode)
                  : '',
              }),
            },
      );
    } catch {
      toaster.show({ type: 'error', title: t('supportEdit.saveFailed') });
    } finally {
      markBusy(false);
      setLogRevision((current) => current + 1);
      reload();
    }
  }

  async function confirm(kind: 'rotate' | 'remove'): Promise<void> {
    markBusy(true);
    try {
      if (kind === 'rotate') {
        const result = await api.request<{ data: IssuedApiClient }>({
          path: `${path}/webhook/rotateSecret`,
          method: 'POST',
        });
        setSecret(result.data.secret);
      } else {
        await api.request({ path: `${path}/webhook`, method: 'DELETE' });
        setSecret(null);
        setUrl('');
        setEvents(WEBHOOK_EVENTS);
        setEnabled(true);
        setSaved({ url: '', events: ordered(WEBHOOK_EVENTS), enabled: true });
        toaster.show({
          type: 'success',
          title: t('apiClients.webhook.removed'),
        });
      }
      setConfirming(null);
    } catch {
      toaster.show({ type: 'error', title: t('supportEdit.saveFailed') });
    } finally {
      markBusy(false);
      setLogRevision((current) => current + 1);
      reload();
    }
  }

  return (
    <div className='flex flex-col gap-6'>
      <FeedbackForm
        id={FORM_ID}
        noValidate
        values={() => ({ url: url.trim(), events: ordered(events), enabled })}
        savedValues={saved}
        onSubmit={(event) => {
          event.preventDefault();
          return save();
        }}
      >
        <FieldGroup>
          {errors.root ? <FormFailure message={errors.root} /> : null}
          <FieldDescription>
            {t('apiClients.webhook.description')}
          </FieldDescription>
          {secret ? (
            <Field>
              <FieldLabel>{t('apiClients.webhook.secretTitle')}</FieldLabel>
              <SecretField
                value={secret}
                label={t('apiClients.webhook.secretTitle')}
              />
              <FieldDescription>
                {t('apiClients.webhook.secretDescription')}
              </FieldDescription>
            </Field>
          ) : null}
          <Field data-invalid={Boolean(errors.url)}>
            <FieldLabel htmlFor={`${FORM_ID}-url`}>
              {t('apiClients.webhook.url')}
              <RequiredMark />
            </FieldLabel>
            <Input
              id={`${FORM_ID}-url`}
              type='url'
              autoComplete='off'
              maxLength={2048}
              disabled={!editable}
              aria-required='true'
              aria-invalid={errors.url ? true : undefined}
              placeholder={t('apiClients.webhook.urlPlaceholder')}
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                setErrors((current) => ({ ...current, url: undefined }));
              }}
            />
            <FieldError
              errors={[errors.url ? { message: errors.url } : undefined]}
            />
          </Field>
          <FieldSet>
            <FieldLegend variant='label'>
              {t('apiClients.webhook.events')}
              <RequiredMark />
            </FieldLegend>
            <div className='flex flex-col gap-2'>
              {WEBHOOK_EVENTS.map((event) => (
                <Field key={event} orientation='horizontal'>
                  <Checkbox
                    id={`${FORM_ID}-${event}`}
                    disabled={!editable}
                    checked={events.includes(event)}
                    onCheckedChange={(checked) => {
                      setEvents((current) =>
                        checked
                          ? [...current, event]
                          : current.filter((item) => item !== event),
                      );
                      setErrors((current) => ({
                        ...current,
                        events: undefined,
                      }));
                    }}
                  />
                  <FieldLabel htmlFor={`${FORM_ID}-${event}`}>
                    {t(EVENT_NAMES[event])}
                  </FieldLabel>
                </Field>
              ))}
            </div>
            <FieldError
              errors={[errors.events ? { message: errors.events } : undefined]}
            />
          </FieldSet>
          <Field orientation='horizontal'>
            <Switch
              id={`${FORM_ID}-enabled`}
              disabled={!editable}
              checked={enabled}
              onCheckedChange={setEnabled}
            />
            <FieldLabel htmlFor={`${FORM_ID}-enabled`}>
              {t('apiClients.webhook.enabled')}
            </FieldLabel>
          </Field>
          {editable ? (
            <div className='flex flex-wrap gap-2'>
              <Button type='submit' disabled={busy}>
                {busy ? <Spinner data-icon='inline-start' /> : null}
                {t('actions.save')}
              </Button>
              {client.webhook ? (
                <>
                  <Button
                    type='button'
                    variant='outline'
                    disabled={busy}
                    onClick={() => void sendTest()}
                  >
                    {t('apiClients.webhook.test')}
                  </Button>
                  <Button
                    type='button'
                    variant='outline'
                    disabled={busy}
                    onClick={() => setConfirming('rotate')}
                  >
                    {t('apiClients.webhook.rotateSecret')}
                  </Button>
                  <Button
                    type='button'
                    variant='outline'
                    disabled={busy}
                    onClick={() => setConfirming('remove')}
                  >
                    {t('apiClients.webhook.remove')}
                  </Button>
                </>
              ) : null}
            </div>
          ) : null}
        </FieldGroup>
      </FeedbackForm>
      <DeliveryLog path={path} editable={editable} revision={logRevision} />
      <AlertDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirming(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirming ? t(`apiClients.webhook.${confirming}Title`) : null}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirming
                ? t(`apiClients.webhook.${confirming}Description`)
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t('actions.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              variant={confirming === 'remove' ? 'destructive' : 'default'}
              onClick={(event) => {
                event.preventDefault();
                if (confirming) void confirm(confirming);
              }}
            >
              {confirming === 'remove'
                ? t('apiClients.webhook.remove')
                : t('apiClients.webhook.rotateSecret')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function errorText(
  t: (key: string, options?: Record<string, unknown>) => string,
  error: string | null,
  statusCode: number | null,
): string {
  if (!error) return statusCode === null ? '—' : String(statusCode);
  const words = ERROR_KEYS.has(error)
    ? t(`apiClients.webhook.errors.${error}`)
    : error;
  return statusCode === null ? words : `${words} (${statusCode})`;
}

function DeliveryLog({
  path,
  editable,
  revision,
}: {
  readonly path: string;
  readonly editable: boolean;
  readonly revision: number;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });
  const request = useListData<{
    data: WebhookDelivery[];
    meta: { total: number };
  }>(
    `${path}/webhookDeliveries?page=${pagination.pageIndex + 1}&pageSize=${pagination.pageSize}`,
  );
  const { reload } = request;
  useEffect(() => {
    if (revision) reload();
  }, [revision, reload]);

  async function retry(id: string): Promise<void> {
    try {
      await api.request({
        path: `${path}/webhookDeliveries/${encodeURIComponent(id)}/retry`,
        method: 'POST',
      });
      toaster.show({
        type: 'success',
        title: t('apiClients.webhook.retryQueued'),
      });
    } catch {
      toaster.show({ type: 'error', title: t('supportEdit.saveFailed') });
    } finally {
      reload();
    }
  }

  const columns: ColumnDef<WebhookDelivery>[] = [
    {
      id: 'createdAt',
      header: t('apiClients.webhook.fields.createdAt'),
      cell: ({ row }) => format.dateTime(row.original.createdAt),
    },
    {
      id: 'event',
      header: t('apiClients.webhook.fields.event'),
      cell: ({ row }) => {
        const key = EVENT_NAMES[row.original.event];
        return key ? t(key) : row.original.event;
      },
    },
    {
      id: 'state',
      header: t('apiClients.webhook.fields.state'),
      cell: ({ row }) => (
        <StatusBadge tone={DELIVERY_TONE[row.original.state]}>
          {t(`apiClients.webhook.states.${row.original.state}`)}
        </StatusBadge>
      ),
    },
    {
      id: 'attempts',
      header: t('apiClients.webhook.fields.attempts'),
      cell: ({ row }) => row.original.attempts,
    },
    {
      id: 'result',
      header: t('apiClients.webhook.fields.result'),
      cell: ({ row }) => (
        <span className='flex flex-col'>
          <span>
            {errorText(t, row.original.error, row.original.statusCode)}
          </span>
          {row.original.nextAttemptAt ? (
            <span className='text-xs text-muted-foreground'>
              {t('apiClients.webhook.nextAttempt', {
                time: format.dateTime(row.original.nextAttemptAt),
              })}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      id: 'actions',
      header: () => (
        <span className='sr-only'>
          {t('apiClients.webhook.fields.actions')}
        </span>
      ),
      cell: ({ row }) => {
        const key = EVENT_NAMES[row.original.event];
        return (
          <RowActions
            label={t('apiClients.actionsMenu', {
              name: `${key ? t(key) : row.original.event} · ${format.dateTime(row.original.createdAt)}`,
            })}
            actions={[
              editable &&
                row.original.state === 'failed' &&
                row.original.event !== 'ping' && {
                  key: 'retry',
                  label: t('apiClients.webhook.retry'),
                  onClick: () => void retry(row.original.id),
                },
            ]}
          />
        );
      },
    },
  ];

  return (
    <section className='flex flex-col gap-2'>
      <div className='flex items-center justify-between'>
        <h3 className='text-sm font-medium'>{t('apiClients.webhook.log')}</h3>
        <Button variant='ghost' size='sm' onClick={reload}>
          <RefreshCwIcon data-icon='inline-start' />
          {t('apiClients.webhook.refresh')}
        </Button>
      </div>
      {request.error ? (
        <LoadError error={request.error} onRetry={reload} />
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
          emptyMessage={t('apiClients.webhook.logEmpty')}
          placeholder={{ density: 'inline' }}
          // Nothing here is selected: the pager says nothing of a selection.
          showSelectedCount={false}
        />
      )}
    </section>
  );
}
