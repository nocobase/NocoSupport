import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { SecretField } from '../api-clients/secret-field.js';
import { DeleteDialog } from '../delete-dialog.js';
import { reasonOf, statusOf } from '../errors.js';
import { JiraColorMark } from '../integrations/marks.js';
import { IntegrationTile } from '../integrations/integration-tile.js';
import { SetupGuide } from '../setup-guide.js';
import {
  settingsCard,
  twoColumnFields,
  settingsPage,
} from '../settings-layout.js';
import { jiraSteps } from '../setup-guides.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';

const FORM_ID = 'jira-app-form';

interface JiraApp {
  readonly configured: boolean;
  readonly enabled: boolean;
  readonly site: string | null;
  readonly login: string | null;
  readonly lastWebhookAt: string | null;
  readonly lastSyncAt: string | null;
  readonly lastError: string | null;
  /** The demo dataset's connection, which plays Jira with a made-up project. */
  readonly demo: boolean;
}

/** Route `/settings/integrations/jira`, under Integrations: the site and credential tasks reach Jira with, and the webhook that tells them first. */
export default function JiraPage(): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'settings', id: 'support.jira' },
    action: 'update',
  });
  const app = useListData<{ data: JiraApp }>('supportJira');
  return (
    <PageContainer className={settingsPage}>
      <PageHeader
        compact
        media={<IntegrationTile icon={JiraColorMark} size='sm' />}
        title={t('jira.title')}
        description={t('jira.description')}
      />
      {app.data ? (
        <SetupGuide
          standalone
          defaultOpen={!app.data.data.configured}
          steps={jiraSteps(t)}
        />
      ) : null}
      {app.error ? (
        <LoadError error={app.error} onRetry={app.reload} />
      ) : app.data ? (
        <>
          <AppForm
            key={String(app.data.data.configured)}
            app={app.data.data}
            editable={can.can}
            onSaved={app.reload}
          />
          {can.can && app.data.data.configured ? (
            <WebhookSetup lastWebhookAt={app.data.data.lastWebhookAt} />
          ) : null}
        </>
      ) : (
        <TableSkeleton />
      )}
    </PageContainer>
  );
}

function AppForm({
  app,
  editable,
  onSaved,
}: {
  readonly app: JiraApp;
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  // The demo's site is no one's to sign in to: a real connection starts from an empty one.
  const [site, setSite] = useState(app.demo ? '' : (app.site ?? ''));
  const [email, setEmail] = useState(app.demo ? '' : (app.login ?? ''));
  const [token, setToken] = useState('');
  const [disconnecting, setDisconnecting] = useState(false);
  const [errors, setErrors] = useState<{
    site?: string;
    email?: string;
    token?: string;
    root?: string;
  }>({});
  const [busy, setBusy] = useState(false);

  async function save(): Promise<void> {
    // A first connection, or a token for the demo's, needs all three.
    const fresh = !app.configured || (app.demo && token.trim() !== '');
    const missing = {
      ...(fresh && !site.trim() ? { site: t('jira.siteRequired') } : {}),
      ...(fresh && !email.trim() ? { email: t('jira.emailRequired') } : {}),
      ...(!app.configured && !token.trim()
        ? { token: t('jira.tokenRequired') }
        : {}),
    };
    if (Object.keys(missing).length > 0) {
      setErrors(missing);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.request({
        path: 'supportJira',
        method: 'PUT',
        json: {
          ...(site.trim() ? { site: site.trim() } : {}),
          ...(email.trim() ? { email: email.trim() } : {}),
          ...(token ? { token } : {}),
        },
      });
      setToken('');
      toaster.show({ type: 'success', title: t('jira.saved') });
      onSaved();
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      if (reason === 'JIRA_CREDENTIALS_REFUSED')
        setErrors({ token: t('jira.refused') });
      else
        setErrors({
          root:
            reason === 'JIRA_UNREACHABLE'
              ? t('jira.unreachable')
              : reason === 'JIRA_SECRETS_NOT_CONFIGURED'
                ? t('jira.secretsNotConfigured')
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
        <h2 className='text-base font-medium'>{t('jira.connection')}</h2>
        {/* The same badge as the integration's card on Integrations. */}
        <StatusBadge
          size='sm'
          tone={
            !app.configured || !app.enabled
              ? 'neutral'
              : app.lastError
                ? 'warning'
                : 'success'
          }
        >
          {t(
            !app.configured || !app.enabled
              ? 'jira.state.off'
              : app.lastError
                ? 'jira.state.error'
                : 'jira.state.connected',
          )}
        </StatusBadge>
        {app.demo ? (
          <StatusBadge size='sm' tone='info'>
            {t('jira.demo')}
          </StatusBadge>
        ) : null}
        {app.login ? (
          <span className='text-sm text-muted-foreground'>
            {t('jira.account', { name: app.login })}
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
          {app.demo ? (
            <FieldDescription>{t('jira.demoHint')}</FieldDescription>
          ) : null}
          <Field data-invalid={Boolean(errors.site)}>
            <FieldLabel htmlFor={`${FORM_ID}-site`}>
              {t('jira.site')}
              {app.configured ? null : <RequiredMark />}
            </FieldLabel>
            <Input
              id={`${FORM_ID}-site`}
              disabled={!editable}
              value={site}
              autoComplete='off'
              placeholder={t('jira.sitePlaceholder')}
              aria-invalid={errors.site ? true : undefined}
              onChange={(event) => setSite(event.target.value)}
            />
            <FieldError
              errors={[errors.site ? { message: errors.site } : undefined]}
            />
          </Field>
          <Field data-invalid={Boolean(errors.email)}>
            <FieldLabel htmlFor={`${FORM_ID}-email`}>
              {t('jira.email')}
              {app.configured ? null : <RequiredMark />}
            </FieldLabel>
            <Input
              id={`${FORM_ID}-email`}
              type='email'
              disabled={!editable}
              value={email}
              autoComplete='off'
              aria-invalid={errors.email ? true : undefined}
              onChange={(event) => setEmail(event.target.value)}
            />
            <FieldError
              errors={[errors.email ? { message: errors.email } : undefined]}
            />
          </Field>
          <Field data-invalid={Boolean(errors.token)}>
            <FieldLabel htmlFor={`${FORM_ID}-token`}>
              {t('jira.token')}
              {app.configured ? null : <RequiredMark />}
            </FieldLabel>
            <Input
              id={`${FORM_ID}-token`}
              type='password'
              autoComplete='new-password'
              disabled={!editable}
              value={token}
              placeholder={app.configured ? t('jira.tokenSaved') : undefined}
              aria-invalid={errors.token ? true : undefined}
              onChange={(event) => setToken(event.target.value)}
            />
            <FieldError
              errors={[errors.token ? { message: errors.token } : undefined]}
            />
          </Field>
          {errors.root ? (
            <FieldError errors={[{ message: errors.root }]} />
          ) : null}
          {app.lastError ? (
            <FieldError
              errors={[
                {
                  message: t('jira.lastError', { code: app.lastError }),
                },
              ]}
            />
          ) : null}
          {/* The buttons, and close under them what syncing does. */}
          <div className='flex flex-col gap-3'>
            {editable ? (
              <div className='flex flex-wrap gap-2'>
                <Button type='submit' disabled={busy}>
                  {busy ? <Spinner data-icon='inline-start' /> : null}
                  {t('jira.save')}
                </Button>
                {/* Rather than a switch that pauses it: disconnecting deletes the token, and connecting asks for it again. */}
                {app.configured ? (
                  <Button
                    type='button'
                    variant='ghost'
                    className='text-destructive hover:text-destructive'
                    disabled={busy}
                    onClick={() => setDisconnecting(true)}
                  >
                    {t('jira.disconnect')}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {app.lastSyncAt ? (
              <p className='text-sm text-muted-foreground'>
                {t('jira.lastSync', {
                  time: format.dateTime(app.lastSyncAt),
                })}
              </p>
            ) : null}
          </div>
        </FieldGroup>
      </form>
      <DeleteDialog
        open={disconnecting}
        onOpenChange={setDisconnecting}
        target={{ name: 'Jira', path: 'supportJira' }}
        title={() => t('jira.disconnectTitle')}
        description={t('jira.disconnectDescription')}
        success={() => t('jira.disconnected')}
        actionLabel={t('jira.disconnect')}
        onDeleted={() => {
          setDisconnecting(false);
          onSaved();
        }}
        onUncertain={onSaved}
      />
    </section>
  );
}

function WebhookSetup({
  lastWebhookAt,
}: {
  readonly lastWebhookAt: string | null;
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const request = useListData<{
    data: { readonly path: string; readonly secret: string } | null;
  }>('supportJira/webhookSetup');
  const setup = request.data?.data;
  if (!setup) return null;
  return (
    <section className={settingsCard}>
      <div className='flex flex-col gap-1.5'>
        <h2 className='text-base font-medium'>{t('jira.webhook')}</h2>
        <p className='text-sm text-muted-foreground'>{t('jira.webhookHint')}</p>
      </div>
      <div className={twoColumnFields}>
        <Field>
          <FieldLabel>{t('jira.webhookUrl')}</FieldLabel>
          <SecretField
            value={`${window.location.origin}${setup.path}`}
            label={t('jira.webhookUrl')}
          />
        </Field>
        <Field>
          <FieldLabel>{t('jira.webhookSecret')}</FieldLabel>
          <SecretField value={setup.secret} label={t('jira.webhookSecret')} />
        </Field>
      </div>
      <p className='text-sm text-muted-foreground'>
        {lastWebhookAt
          ? t('jira.lastWebhook', { time: format.dateTime(lastWebhookAt) })
          : t('jira.noWebhook')}
      </p>
    </section>
  );
}
