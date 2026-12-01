import { ApiClientError, useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { type ReactElement, useState } from 'react';
import { Outlet } from 'react-router';

import { markFormSaved } from '#components/discard-guard';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { DataTable } from '#components/data-table';
import { Badge } from '#components/ui/badge';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { ChannelTile } from '../channels/channel-tile.js';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { SecretField } from '../api-clients/secret-field.js';
import { DeleteDialog } from '../delete-dialog.js';
import { reasonOf, statusOf } from '../errors.js';
import { ConnectionBadge } from '../im-channel/connection-badge.js';
import { ConnectionsNote } from '../im-channel/connections-note.js';
import { SetupGuide } from '../setup-guide.js';
import { whatsappSteps } from '../setup-guides.js';
import { ImAutoRepliesSection } from '../im-channel/auto-replies.js';
import {
  settingsCard,
  twoColumnFields,
  settingsPage,
} from '../settings-layout.js';
import { ImGroupsSection } from '../im-channel/groups-section.js';
import type { ImGroup, ImOutletContext } from '../im-channel/types.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';

const FORM_ID = 'whatsapp-app-form';

interface WhatsappApp {
  readonly configured: boolean;
  readonly phoneNumberId: string | null;
  readonly wabaId: string | null;
  readonly templatesSyncedAt: string | null;
  readonly templatesSyncError: string | null;
  readonly displayPhone: string | null;
  readonly displayName: string | null;
  readonly locale: 'zh-CN' | 'en-US';
  readonly enabled: boolean;
  readonly lastWebhookAt: string | null;
  readonly connection: {
    readonly state: 'off' | 'connecting' | 'connected' | 'error';
  };
}

/** Route `/settings/whatsapp`: the number this deployment connects, and which customer is which contact. */
export default function WhatsappPage(): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'settings', id: 'support.whatsapp' },
    action: 'update',
  });
  const app = useListData<{ data: WhatsappApp }>('supportWhatsapp');
  const groups = useListData<{ data: ImGroup[] }>('supportWhatsapp/groups');
  const context: ImOutletContext = {
    reload: groups.reload,
    groups: groups.data?.data,
  };
  return (
    <>
      <PageContainer className={settingsPage}>
        <PageHeader
          compact
          media={<ChannelTile source='whatsapp' />}
          title={t('whatsapp.title')}
          description={t('whatsapp.description')}
        />
        {app.data ? (
          <SetupGuide
            standalone
            defaultOpen={!app.data.data.configured}
            steps={whatsappSteps(t)}
          />
        ) : null}
        {app.error ? (
          <LoadError error={app.error} onRetry={app.reload} />
        ) : app.data ? (
          <AppForm
            key={String(app.data.data.configured)}
            app={app.data.data}
            editable={can.can}
            onSaved={app.reload}
          />
        ) : (
          <TableSkeleton />
        )}
        {can.can && app.data?.data.configured ? (
          <WebhookSetup lastWebhookAt={app.data.data.lastWebhookAt} />
        ) : null}
        {app.data?.data.configured ? (
          <TemplatesSection
            app={app.data.data}
            editable={can.can}
            onSynced={app.reload}
          />
        ) : null}
        <ImGroupsSection
          request={groups}
          editable={can.can}
          base='supportWhatsapp'
          title={t('whatsapp.groups')}
          hint={t('whatsapp.groupsHint')}
          showKind={false}
        />
        <ImAutoRepliesSection
          base='supportWhatsapp'
          channel='whatsapp'
          personal
          editable={can.can}
        />
      </PageContainer>
      <Outlet context={context} />
    </>
  );
}

function AppForm({
  app,
  editable,
  onSaved,
}: {
  readonly app: WhatsappApp;
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [phoneNumberId, setPhoneNumberId] = useState(app.phoneNumberId ?? '');
  const [wabaId, setWabaId] = useState(app.wabaId ?? '');
  const [accessToken, setAccessToken] = useState('');
  const [appSecret, setAppSecret] = useState('');
  // Disconnecting deletes the connection, and connecting asks for everything again.
  const [disconnecting, setDisconnecting] = useState(false);
  const [errors, setErrors] = useState<{
    phoneNumberId?: string;
    accessToken?: string;
    appSecret?: string;
    root?: string;
  }>({});
  const [busy, setBusy] = useState(false);

  async function save(): Promise<void> {
    const next = {
      phoneNumberId: phoneNumberId.trim()
        ? undefined
        : t('whatsapp.phoneNumberIdRequired'),
      accessToken:
        accessToken || app.configured
          ? undefined
          : t('whatsapp.accessTokenRequired'),
      appSecret:
        appSecret || app.configured
          ? undefined
          : t('whatsapp.appSecretRequired'),
    };
    if (next.phoneNumberId || next.accessToken || next.appSecret) {
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.request({
        path: 'supportWhatsapp',
        method: 'PUT',
        json: {
          phoneNumberId: phoneNumberId.trim(),
          wabaId: wabaId.trim(),
          ...(accessToken ? { accessToken } : {}),
          ...(appSecret ? { appSecret } : {}),
          enabled: true,
        },
      });
      setAccessToken('');
      setAppSecret('');
      toaster.show({ type: 'success', title: t('whatsapp.saved') });
      // Saved: closing the drawer it may be in does not ask to discard it.
      markFormSaved(document.forms.namedItem(FORM_ID));
      onSaved();
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      setErrors({
        root:
          reason === 'WHATSAPP_CREDENTIALS_REFUSED'
            ? t('whatsapp.refused', { code: codeOf(failure) })
            : reason === 'WHATSAPP_UNREACHABLE'
              ? t('whatsapp.unreachable')
              : reason === 'WHATSAPP_SECRETS_NOT_CONFIGURED'
                ? t('whatsapp.secretsNotConfigured')
                : statusOf(failure) === 403
                  ? t('support.saveError.forbidden')
                  : t('supportEdit.saveFailed'),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={settingsCard}>
      <div className='flex flex-wrap items-center gap-2'>
        <h2 className='text-base font-medium'>{t('whatsapp.connection')}</h2>
        <ConnectionBadge state={app.connection.state} />
        {app.displayPhone ? (
          <span className='text-sm text-muted-foreground'>
            {t('whatsapp.number', { number: app.displayPhone })}
          </span>
        ) : null}
      </div>
      <form
        id={FORM_ID}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <FieldGroup className={twoColumnFields}>
          <Field data-invalid={Boolean(errors.phoneNumberId)}>
            <FieldLabel htmlFor={`${FORM_ID}-phone`}>
              {t('whatsapp.phoneNumberId')}
              <RequiredMark />
            </FieldLabel>
            <Input
              id={`${FORM_ID}-phone`}
              autoComplete='off'
              disabled={!editable}
              value={phoneNumberId}
              aria-invalid={errors.phoneNumberId ? true : undefined}
              onChange={(event) => setPhoneNumberId(event.target.value)}
            />
            <FieldError
              errors={[
                errors.phoneNumberId
                  ? { message: errors.phoneNumberId }
                  : undefined,
              ]}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${FORM_ID}-waba`}>
              {t('whatsapp.wabaId')}
            </FieldLabel>
            <Input
              id={`${FORM_ID}-waba`}
              autoComplete='off'
              disabled={!editable}
              value={wabaId}
              onChange={(event) => setWabaId(event.target.value)}
            />
            <FieldDescription>{t('whatsapp.wabaIdHint')}</FieldDescription>
          </Field>
          {(
            [
              [
                'accessToken',
                accessToken,
                setAccessToken,
                'whatsapp.accessToken',
              ],
              ['appSecret', appSecret, setAppSecret, 'whatsapp.appSecret'],
            ] as const
          ).map(([name, value, set, label]) => (
            <Field key={name} data-invalid={Boolean(errors[name])}>
              <FieldLabel htmlFor={`${FORM_ID}-${name}`}>
                {t(label)}
                {app.configured ? null : <RequiredMark />}
              </FieldLabel>
              <Input
                id={`${FORM_ID}-${name}`}
                type='password'
                autoComplete='new-password'
                disabled={!editable}
                value={value}
                placeholder={
                  app.configured ? t('whatsapp.savedHint') : undefined
                }
                aria-invalid={errors[name] ? true : undefined}
                onChange={(event) => set(event.target.value)}
              />
              <FieldError
                errors={[errors[name] ? { message: errors[name] } : undefined]}
              />
            </Field>
          ))}
          {errors.root ? (
            <FieldError errors={[{ message: errors.root }]} />
          ) : null}
          {editable ? (
            <div className='flex flex-wrap gap-2'>
              <Button type='submit' disabled={busy}>
                {busy ? <Spinner data-icon='inline-start' /> : null}
                {t('whatsapp.save')}
              </Button>
              {app.configured ? (
                <Button
                  type='button'
                  variant='ghost'
                  className='text-destructive hover:text-destructive'
                  disabled={busy}
                  onClick={() => setDisconnecting(true)}
                >
                  {t('whatsapp.disconnect')}
                </Button>
              ) : null}
            </div>
          ) : null}
        </FieldGroup>
      </form>
      <DeleteDialog
        open={disconnecting}
        onOpenChange={setDisconnecting}
        target={{ name: t('whatsapp.title'), path: 'supportWhatsapp' }}
        title={() => t('whatsapp.disconnectTitle')}
        description={t('whatsapp.disconnectDescription')}
        success={() => t('whatsapp.disconnected')}
        actionLabel={t('whatsapp.disconnect')}
        onDeleted={() => {
          setDisconnecting(false);
          onSaved();
        }}
        onUncertain={onSaved}
      />
      {app.configured ? <ConnectionsNote /> : null}
    </section>
  );
}

/** What to paste into Meta's dashboard, and whether Meta has called yet. */
function WebhookSetup({
  lastWebhookAt,
}: {
  readonly lastWebhookAt: string | null;
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const request = useListData<{
    data: { readonly path: string; readonly verifyToken: string } | null;
  }>('supportWhatsapp/webhookSetup');
  const setup = request.data?.data;
  if (!setup) return null;
  return (
    <section className={settingsCard}>
      <div className='flex flex-col gap-1.5'>
        <h2 className='text-base font-medium'>{t('whatsapp.webhook')}</h2>
        <p className='text-sm text-muted-foreground'>
          {t('whatsapp.webhookHint')}
        </p>
      </div>
      <div className={twoColumnFields}>
        <Field>
          <FieldLabel>{t('whatsapp.webhookUrl')}</FieldLabel>
          <SecretField
            value={`${window.location.origin}${setup.path}`}
            label={t('whatsapp.webhookUrl')}
          />
        </Field>
        <Field>
          <FieldLabel>{t('whatsapp.verifyToken')}</FieldLabel>
          <SecretField
            value={setup.verifyToken}
            label={t('whatsapp.verifyToken')}
          />
        </Field>
      </div>
      <p className='text-sm text-muted-foreground'>
        {lastWebhookAt
          ? t('whatsapp.lastWebhook', { time: format.dateTime(lastWebhookAt) })
          : t('whatsapp.noWebhook')}
      </p>
    </section>
  );
}

/** Meta's reason for a refusal, as the server passes it on. */
function codeOf(failure: unknown): string {
  if (!(failure instanceof ApiClientError)) return '—';
  const payload = failure.payload as
    | { readonly error?: { readonly metadata?: { readonly code?: unknown } } }
    | undefined;
  const code = payload?.error?.metadata?.code;
  return typeof code === 'string' ? code : '—';
}

interface TemplateRow {
  readonly id: string;
  readonly name: string;
  readonly language: string;
  readonly category: string;
  readonly status: string;
  readonly obstacle: string | null;
}

/** The templates as last read from Meta, and whether each can be sent from a ticket. */
function TemplatesSection({
  app,
  editable,
  onSynced,
}: {
  readonly app: WhatsappApp;
  readonly editable: boolean;
  readonly onSynced: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const request = useListData<{ data: TemplateRow[] }>(
    'supportWhatsapp/templates',
  );
  const [busy, setBusy] = useState(false);

  async function sync(): Promise<void> {
    setBusy(true);
    try {
      await api.request({
        path: 'supportWhatsapp/templates/sync',
        method: 'POST',
      });
      toaster.show({ type: 'success', title: t('whatsapp.templates.synced') });
    } catch (failure: unknown) {
      toaster.show({
        type: 'error',
        title: t('whatsapp.templates.syncFailed', { code: codeOf(failure) }),
      });
    } finally {
      setBusy(false);
      request.reload();
      onSynced();
    }
  }

  const columns: ColumnDef<TemplateRow>[] = [
    {
      id: 'name',
      header: t('whatsapp.templates.fields.name'),
      cell: ({ row }) => (
        <span className='font-medium'>{row.original.name}</span>
      ),
    },
    {
      id: 'language',
      header: t('whatsapp.templates.fields.language'),
      cell: ({ row }) => row.original.language,
    },
    {
      id: 'category',
      header: t('whatsapp.templates.fields.category'),
      cell: ({ row }) => row.original.category,
    },
    {
      id: 'status',
      header: t('whatsapp.templates.fields.status'),
      cell: ({ row }) => row.original.status,
    },
    {
      id: 'usable',
      header: t('whatsapp.templates.fields.usable'),
      cell: ({ row }) =>
        row.original.obstacle ? (
          <span className='text-muted-foreground'>
            {t(`whatsapp.templates.obstacles.${row.original.obstacle}`)}
          </span>
        ) : (
          <Badge variant='outline'>{t('whatsapp.templates.usable')}</Badge>
        ),
    },
  ];

  return (
    <section className={settingsCard}>
      <div className='flex flex-wrap items-start justify-between gap-2'>
        <div className='flex flex-col gap-1.5'>
          <h2 className='text-base font-medium'>
            {t('whatsapp.templates.title')}
          </h2>
          <p className='text-sm text-muted-foreground'>
            {t('whatsapp.templates.hint')}
          </p>
          <p className='text-sm text-muted-foreground'>
            {app.templatesSyncedAt
              ? t('whatsapp.templates.lastSync', {
                  time: format.dateTime(app.templatesSyncedAt),
                })
              : t('whatsapp.templates.neverSynced')}
          </p>
          {app.templatesSyncError ? (
            <p className='text-sm text-destructive'>
              {t('whatsapp.templates.syncFailed', {
                code: app.templatesSyncError,
              })}
            </p>
          ) : null}
        </div>
        {editable && app.wabaId ? (
          <Button
            type='button'
            variant='outline'
            disabled={busy}
            onClick={() => void sync()}
          >
            {busy ? <Spinner data-icon='inline-start' /> : null}
            {t('whatsapp.templates.sync')}
          </Button>
        ) : null}
      </div>
      {request.error ? (
        <LoadError error={request.error} onRetry={request.reload} />
      ) : request.loading ? (
        <TableSkeleton />
      ) : (
        <DataTable
          columns={columns}
          data={request.data?.data ?? []}
          pagination={false}
          emptyMessage={t('whatsapp.templates.empty')}
        />
      )}
    </section>
  );
}
