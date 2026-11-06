import { ApiClientError, useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';
import { Outlet } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';
import { useListData } from '#hooks/use-list-data';

import { SecretField } from '../api-clients/secret-field.js';
import { reasonOf, statusOf } from '../errors.js';
import { ImGroupsSection } from '../im-channel/groups-section.js';
import type { ImGroup, ImOutletContext } from '../im-channel/types.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';

const FORM_ID = 'whatsapp-app-form';
const LOCALES = ['en-US', 'zh-CN'] as const;

interface WhatsappApp {
  readonly configured: boolean;
  readonly phoneNumberId: string | null;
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
      <PageContainer>
        <PageHeader
          title={t('whatsapp.title')}
          description={t('whatsapp.description')}
        />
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
        <ImGroupsSection
          request={groups}
          editable={can.can}
          base='supportWhatsapp'
          title={t('whatsapp.groups')}
          hint={t('whatsapp.groupsHint')}
          showKind={false}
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
  const [accessToken, setAccessToken] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [locale, setLocale] = useState(app.locale);
  const [enabled, setEnabled] = useState(app.configured ? app.enabled : true);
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
          ...(accessToken ? { accessToken } : {}),
          ...(appSecret ? { appSecret } : {}),
          locale,
          enabled,
        },
      });
      setAccessToken('');
      setAppSecret('');
      toaster.show({ type: 'success', title: t('whatsapp.saved') });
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
    <section className='mb-8 flex flex-col gap-3'>
      <div className='flex flex-wrap items-center gap-2'>
        <h2 className='text-base font-medium'>{t('whatsapp.connection')}</h2>
        <Badge variant='outline'>
          {t(`imChannel.state.${app.connection.state}`)}
        </Badge>
        {app.displayPhone ? (
          <span className='text-sm text-muted-foreground'>
            {t('whatsapp.number', { number: app.displayPhone })}
          </span>
        ) : null}
      </div>
      <form
        id={FORM_ID}
        noValidate
        className='max-w-xl'
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <FieldGroup>
          <FieldDescription>{t('whatsapp.connectionHint')}</FieldDescription>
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
          <Field>
            <FieldLabel>{t('whatsapp.locale')}</FieldLabel>
            <Select
              value={locale}
              disabled={!editable}
              items={Object.fromEntries(
                LOCALES.map((value) => [
                  value,
                  t(`imChannel.locales.${value}`),
                ]),
              )}
              onValueChange={(value) => {
                if (value === 'zh-CN' || value === 'en-US') setLocale(value);
              }}
            >
              <SelectTrigger aria-label={t('whatsapp.locale')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LOCALES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`imChannel.locales.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field orientation='horizontal'>
            <Switch
              id={`${FORM_ID}-enabled`}
              disabled={!editable}
              checked={enabled}
              onCheckedChange={setEnabled}
            />
            <FieldLabel htmlFor={`${FORM_ID}-enabled`}>
              {t('whatsapp.enabled')}
            </FieldLabel>
          </Field>
          {errors.root ? (
            <FieldError errors={[{ message: errors.root }]} />
          ) : null}
          {editable ? (
            <div>
              <Button type='submit' disabled={busy}>
                {busy ? <Spinner data-icon='inline-start' /> : null}
                {t('whatsapp.save')}
              </Button>
            </div>
          ) : null}
        </FieldGroup>
      </form>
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
    <section className='mb-8 flex max-w-xl flex-col gap-3'>
      <div>
        <h2 className='text-base font-medium'>{t('whatsapp.webhook')}</h2>
        <p className='text-sm text-muted-foreground'>
          {t('whatsapp.webhookHint')}
        </p>
      </div>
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
