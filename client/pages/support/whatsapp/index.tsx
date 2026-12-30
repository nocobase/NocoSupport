import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { type ReactElement, useState } from 'react';

import { DataTable } from '#components/data-table';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Field, FieldLabel } from '#components/ui/field';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { SecretField } from '../api-clients/secret-field.js';
import { whatsappSteps } from '../setup-guides.js';
import { settingsCard, twoColumnFields } from '../settings-layout.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';

import { channelErrorCode } from '../im-channel/connection-errors.js';
import { ConnectionForm } from '../im-channel/connection-form.js';
import {
  ImChannelSettingsPage,
  type ConnectionProps,
  type ChannelSettingsProps,
} from '../im-channel/settings-page.js';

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

export default function WhatsappPage(
  props: ChannelSettingsProps = {},
): ReactElement {
  const { t } = useTranslation();
  return (
    <ImChannelSettingsPage<WhatsappApp>
      {...props}
      channel='whatsapp'
      steps={() => whatsappSteps(t)}
      form={AppForm}
    />
  );
}

function AppForm(props: ConnectionProps<WhatsappApp>): ReactElement {
  const { t } = useTranslation();
  const { app, editable } = props;
  return (
    <>
      <ConnectionForm
        {...props}
        summary={
          app.displayPhone
            ? t('whatsapp.number', { number: app.displayPhone })
            : null
        }
        fields={[
          {
            name: 'phoneNumberId',
            label: t('whatsapp.phoneNumberId'),
            initial: app.phoneNumberId,
            required: t('whatsapp.phoneNumberIdRequired'),
          },
          {
            name: 'wabaId',
            label: t('whatsapp.wabaId'),
            initial: app.wabaId,
            hint: t('whatsapp.wabaIdHint'),
          },
          {
            name: 'accessToken',
            label: t('whatsapp.accessToken'),
            required: t('whatsapp.accessTokenRequired'),
            secretPlaceholder: t('whatsapp.savedHint'),
          },
          {
            name: 'appSecret',
            label: t('whatsapp.appSecret'),
            required: t('whatsapp.appSecretRequired'),
            secretPlaceholder: t('whatsapp.savedHint'),
          },
        ]}
      />
      {app.configured && editable ? (
        <WebhookSetup lastWebhookAt={app.lastWebhookAt} />
      ) : null}
      {app.configured ? (
        <TemplatesSection
          app={app}
          editable={editable}
          onSynced={props.onSaved}
        />
      ) : null}
    </>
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
        title: t('whatsapp.templates.syncFailed', {
          code: channelErrorCode(failure),
        }),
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
          <StatusBadge tone='success'>
            {t('whatsapp.templates.usable')}
          </StatusBadge>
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
          placeholder={{ density: 'inline' }}
        />
      )}
    </section>
  );
}
