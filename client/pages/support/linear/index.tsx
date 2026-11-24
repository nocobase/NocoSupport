import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useState } from 'react';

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
import { reasonOf, statusOf, violatedFields } from '../errors.js';
import {
  type GithubRepository,
  useRememberedRepositories,
} from '../github/remembered-repositories.js';
import { RepoField } from '../github/repo-field.js';
import { LinearMark } from '../integrations/marks.js';
import { IntegrationTile } from '../integrations/integration-tile.js';
import { SetupGuide } from '../setup-guide.js';
import {
  settingsCard,
  twoColumnFields,
  settingsPage,
} from '../settings-layout.js';
import { linearSteps } from '../setup-guides.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';

const FORM_ID = 'linear-app-form';

interface LinearApp {
  readonly configured: boolean;
  readonly enabled: boolean;
  readonly login: string | null;
  readonly defaultRepo: string | null;
  readonly lastWebhookAt: string | null;
  readonly lastSyncAt: string | null;
  readonly lastError: string | null;
  /** Whether Linear's signing secret for the webhook is saved. */
  readonly webhookSigned: boolean;
  /** The demo dataset's connection, which plays Linear with a made-up team. */
  readonly demo: boolean;
}

/** Route `/settings/integrations/linear`, under Integrations: the API key tasks reach Linear with, and the webhook that tells them first. */
export default function LinearPage(): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'settings', id: 'support.linear' },
    action: 'update',
  });
  const app = useListData<{ data: LinearApp }>('supportLinear');
  return (
    <PageContainer className={settingsPage}>
      <PageHeader
        compact
        media={<IntegrationTile icon={LinearMark} size='sm' />}
        title={t('linear.title')}
        description={t('linear.description')}
      />
      {app.data ? (
        <SetupGuide
          standalone
          defaultOpen={!app.data.data.configured}
          steps={linearSteps(t)}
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
            <WebhookSetup app={app.data.data} onSaved={app.reload} />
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
  readonly app: LinearApp;
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const [token, setToken] = useState('');
  const [defaultRepo, setDefaultRepo] = useState(app.defaultRepo ?? '');
  const [disconnecting, setDisconnecting] = useState(false);
  const repoOptions = useRepoOptions(token.trim(), editable && app.configured);
  const [errors, setErrors] = useState<{
    token?: string;
    repo?: string;
    root?: string;
  }>({});
  const [busy, setBusy] = useState(false);

  async function save(): Promise<void> {
    if (!token && !app.configured) {
      setErrors({ token: t('linear.tokenRequired') });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const saved = await api.request<{ data: LinearApp }>({
        path: 'supportLinear',
        method: 'PUT',
        json: {
          ...(token ? { token } : {}),
          defaultRepo: defaultRepo.trim() || null,
        },
      });
      setToken('');
      // As Linear writes the team's key, which may differ from what was typed.
      setDefaultRepo(saved.data.defaultRepo ?? '');
      toaster.show({ type: 'success', title: t('linear.saved') });
      onSaved();
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      if (reason === 'LINEAR_CREDENTIALS_REFUSED')
        setErrors({ token: t('linear.refused') });
      // What is wrong with the default repository, under it.
      else if (reason === 'LINEAR_TEAM_NOT_FOUND')
        setErrors({ repo: t('linear.repoNotFound') });
      else if (violatedFields(failure).includes('defaultRepo'))
        setErrors({ repo: t('linear.repoInvalid') });
      else
        setErrors({
          root:
            reason === 'LINEAR_UNREACHABLE'
              ? t('linear.unreachable')
              : reason === 'LINEAR_SECRETS_NOT_CONFIGURED'
                ? t('linear.secretsNotConfigured')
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
        <h2 className='text-base font-medium'>{t('linear.connection')}</h2>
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
              ? 'linear.state.off'
              : app.lastError
                ? 'linear.state.error'
                : 'linear.state.connected',
          )}
        </StatusBadge>
        {app.demo ? (
          <StatusBadge size='sm' tone='info'>
            {t('linear.demo')}
          </StatusBadge>
        ) : null}
        {app.login ? (
          <span className='text-sm text-muted-foreground'>
            {t('linear.account', { name: app.login })}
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
            <FieldDescription>{t('linear.demoHint')}</FieldDescription>
          ) : null}
          <Field data-invalid={Boolean(errors.token)}>
            <FieldLabel htmlFor={`${FORM_ID}-token`}>
              {t('linear.token')}
              {app.configured ? null : <RequiredMark />}
            </FieldLabel>
            <Input
              id={`${FORM_ID}-token`}
              type='password'
              autoComplete='new-password'
              disabled={!editable}
              value={token}
              placeholder={app.configured ? t('linear.tokenSaved') : undefined}
              aria-invalid={errors.token ? true : undefined}
              onChange={(event) => setToken(event.target.value)}
            />
            <FieldError
              errors={[errors.token ? { message: errors.token } : undefined]}
            />
          </Field>
          <Field data-invalid={Boolean(errors.repo)}>
            <FieldLabel htmlFor={`${FORM_ID}-repo`}>
              {t('linear.defaultRepo')}
            </FieldLabel>
            <RepoField
              id={`${FORM_ID}-repo`}
              platform='linear'
              disabled={!editable}
              value={defaultRepo}
              placeholder={t('linear.defaultRepoPlaceholder')}
              invalid={Boolean(errors.repo)}
              options={repoOptions}
              onChange={(value) => {
                setDefaultRepo(value);
                if (errors.repo) setErrors({});
              }}
            />
            {/* What it is for is in its label: only a refusal goes under it. */}
            {errors.repo ? (
              <FieldError errors={[{ message: errors.repo }]} />
            ) : null}
          </Field>
          {errors.root ? (
            <FieldError errors={[{ message: errors.root }]} />
          ) : null}
          {app.lastError ? (
            <FieldError
              errors={[
                {
                  message: t('linear.lastError', { code: app.lastError }),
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
                  {t('linear.save')}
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
                    {t('linear.disconnect')}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {app.lastSyncAt ? (
              <p className='text-sm text-muted-foreground'>
                {t('linear.lastSync', {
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
        target={{ name: 'Linear', path: 'supportLinear' }}
        title={() => t('linear.disconnectTitle')}
        description={t('linear.disconnectDescription')}
        success={() => t('linear.disconnected')}
        actionLabel={t('linear.disconnect')}
        onDeleted={() => {
          setDisconnecting(false);
          onSaved();
        }}
        onUncertain={onSaved}
      />
    </section>
  );
}

/**
 * The teams to offer as the default: those of the key being typed, once typing pauses, or of the saved one.
 * Settings read them themselves, as the list tasks use knows only the saved token, and only once it is saved.
 */
function useRepoOptions(
  typed: string,
  saved: boolean,
): readonly GithubRepository[] {
  const api = useApiClient();
  // Each answer with the token it is for: '' for the saved one.
  const [answer, setAnswer] = useState<{
    readonly token: string;
    readonly list: readonly GithubRepository[];
  }>();
  useEffect(() => {
    if (!typed && !saved) return;
    let current = true;
    const timer = window.setTimeout(
      () => {
        api
          .request<{ data: readonly GithubRepository[] }>({
            path: 'supportLinear/repositories',
            method: 'POST',
            json: typed ? { token: typed } : {},
          })
          .then(
            (answered) => {
              if (current) setAnswer({ token: typed, list: answered.data });
            },
            // Only suggestions: the field still takes a name typed.
            () => {
              if (current) setAnswer({ token: typed, list: [] });
            },
          );
      },
      typed ? 400 : 0,
    );
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [api, typed, saved]);
  const mine = answer?.token === typed ? answer.list : undefined;
  // The saved token's list is remembered across visits; a token being typed is another's, until it is saved.
  const savedList = useRememberedRepositories(
    'supportLinear/repositories',
    !typed && saved ? mine : undefined,
  );
  if (typed) return mine ?? [];
  return saved ? savedList : [];
}

/**
 * Where Linear's webhook goes, and the signing secret Linear shows once the webhook is added there, pasted back here:
 * until it is, no delivery is taken, and tasks wait for the schedule.
 */
function WebhookSetup({
  app,
  onSaved,
}: {
  readonly app: LinearApp;
  readonly onSaved: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const request = useListData<{
    data: { readonly path: string } | null;
  }>('supportLinear/webhookSetup');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const setup = request.data?.data;
  if (!setup) return null;

  async function saveSecret(): Promise<void> {
    if (!secret.trim()) return;
    setBusy(true);
    setError(undefined);
    try {
      await api.request({
        path: 'supportLinear',
        method: 'PUT',
        json: { defaultRepo: app.defaultRepo, webhookSecret: secret.trim() },
      });
      setSecret('');
      toaster.show({ type: 'success', title: t('linear.webhookSecretSaved') });
      onSaved();
    } catch (failure: unknown) {
      setError(
        statusOf(failure) === 403
          ? t('support.saveError.forbidden')
          : t('supportEdit.saveFailed'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={settingsCard}>
      <div className='flex flex-col gap-1.5'>
        <h2 className='text-base font-medium'>{t('linear.webhook')}</h2>
        <p className='text-sm text-muted-foreground'>
          {t('linear.webhookHint')}
        </p>
      </div>
      <Field>
        <FieldLabel>{t('linear.webhookUrl')}</FieldLabel>
        <SecretField
          value={`${window.location.origin}${setup.path}`}
          label={t('linear.webhookUrl')}
        />
      </Field>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void saveSecret();
        }}
      >
        <Field data-invalid={error ? true : undefined}>
          <FieldLabel htmlFor='linear-webhook-secret'>
            {t('linear.webhookSecret')}
          </FieldLabel>
          <div className='flex gap-2'>
            <Input
              id='linear-webhook-secret'
              type='password'
              autoComplete='new-password'
              value={secret}
              placeholder={
                app.webhookSigned
                  ? t('linear.webhookSecretSaved')
                  : t('linear.webhookSecretPlaceholder')
              }
              aria-invalid={error ? true : undefined}
              onChange={(event) => setSecret(event.target.value)}
            />
            <Button
              type='submit'
              variant='outline'
              disabled={busy || !secret.trim()}
            >
              {busy ? <Spinner data-icon='inline-start' /> : null}
              {t('linear.save')}
            </Button>
          </div>
          {error ? (
            <FieldError errors={[{ message: error }]} />
          ) : app.webhookSigned ? null : (
            <FieldDescription>{t('linear.webhookUnsigned')}</FieldDescription>
          )}
        </Field>
      </form>
      <p className='text-sm text-muted-foreground'>
        {app.lastWebhookAt
          ? t('linear.lastWebhook', {
              time: format.dateTime(app.lastWebhookAt),
            })
          : t('linear.noWebhook')}
      </p>
    </section>
  );
}
