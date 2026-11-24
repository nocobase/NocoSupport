import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useState } from 'react';

import { Github } from 'lucide-react';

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
import {
  reasonOf,
  refusalDetail,
  refusedRepo,
  statusOf,
  violatedFields,
} from '../errors.js';
import {
  type GithubRepository,
  useRememberedRepositories,
} from './remembered-repositories.js';
import { RepoField } from './repo-field.js';
import { AgentReposField } from './agent-repos-field.js';
import { type AgentRepo, withTyped } from './agent-repos.js';
import { useScrollToHash } from '../connections/use-scroll-to-hash.js';
import { IntegrationTile } from '../integrations/integration-tile.js';
import { SetupGuide } from '../setup-guide.js';
import {
  settingsCard,
  twoColumnFields,
  settingsPage,
} from '../settings-layout.js';
import { githubSteps } from '../setup-guides.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';

const FORM_ID = 'github-app-form';

interface GithubApp {
  readonly configured: boolean;
  readonly enabled: boolean;
  readonly login: string | null;
  readonly defaultRepo: string | null;
  readonly lastWebhookAt: string | null;
  readonly lastSyncAt: string | null;
  readonly lastError: string | null;
  /** The repositories the agents may read, each with whether the token reads its contents. */
  readonly agentRepos: readonly AgentRepo[];
  /** The demo dataset's connection, which plays GitHub with a made-up repository. */
  readonly demo: boolean;
}

/**
 * Route `/settings/integrations/github`, under Connections: one connection with two purposes, each in a part of its
 * own. The token tasks reach GitHub with and the webhook that tells them first, and the repositories the agents may
 * read through the same token.
 */
export default function GithubPage(): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'settings', id: 'support.github' },
    action: 'update',
  });
  const app = useListData<{ data: GithubApp }>('supportGithub');
  return (
    <PageContainer className={settingsPage}>
      <PageHeader
        compact
        media={<IntegrationTile icon={Github} size='sm' />}
        title={t('github.title')}
        description={t('github.description')}
      />
      {app.data ? (
        <SetupGuide
          standalone
          defaultOpen={!app.data.data.configured}
          steps={githubSteps(t)}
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
  readonly app: GithubApp;
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  // The agents' card on Connections opens the page at their part of the form (`#agent-read`).
  useScrollToHash();
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const [token, setToken] = useState('');
  const [defaultRepo, setDefaultRepo] = useState(app.defaultRepo ?? '');
  const [agentRepos, setAgentRepos] = useState<readonly AgentRepo[]>(
    app.agentRepos ?? [],
  );
  const [addingRepo, setAddingRepo] = useState('');
  const [disconnecting, setDisconnecting] = useState(false);
  const repoOptions = useRepoOptions(token.trim(), editable && app.configured);
  const [errors, setErrors] = useState<{
    token?: string;
    repo?: string;
    agentRepos?: string;
    root?: string;
  }>({});
  const [busy, setBusy] = useState(false);
  // A refusal with what GitHub itself said, such as an organization's rule on personal tokens, which says what to do.
  const withGithubWords = (message: string, failure: unknown): string => {
    const detail = refusalDetail(failure);
    return detail
      ? `${message} ${t('github.githubSaid', { detail })}`
      : message;
  };

  async function save(): Promise<void> {
    if (!token && !app.configured) {
      setErrors({ token: t('github.tokenRequired') });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const saved = await api.request<{ data: GithubApp }>({
        path: 'supportGithub',
        method: 'PUT',
        json: {
          ...(token ? { token } : {}),
          defaultRepo: defaultRepo.trim() || null,
          agentRepos: withTyped(agentRepos, addingRepo).map(
            (repo) => repo.fullName,
          ),
        },
      });
      setToken('');
      // As GitHub spells it, which may differ from what was typed.
      setDefaultRepo(saved.data.defaultRepo ?? '');
      setAgentRepos(saved.data.agentRepos ?? []);
      setAddingRepo('');
      toaster.show({ type: 'success', title: t('github.saved') });
      onSaved();
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      if (reason === 'GITHUB_CREDENTIALS_REFUSED')
        setErrors({ token: t('github.refused') });
      // What is wrong with the default repository, under it.
      else if (reason === 'GITHUB_REPO_NOT_FOUND')
        setErrors({ repo: t('github.repoNotFound') });
      else if (reason === 'GITHUB_REPO_FORBIDDEN')
        setErrors({
          repo: withGithubWords(t('github.repoForbidden'), failure),
        });
      else if (reason === 'GITHUB_REPO_NO_ISSUES')
        setErrors({ repo: t('github.repoNoIssues') });
      else if (reason === 'GITHUB_AGENT_REPO_NOT_FOUND')
        setErrors({
          agentRepos: t('github.agentRepoNotFound', {
            name: refusedRepo(failure),
          }),
        });
      else if (reason === 'GITHUB_AGENT_REPO_FORBIDDEN')
        setErrors({
          agentRepos: withGithubWords(
            t('github.agentRepoForbidden', { name: refusedRepo(failure) }),
            failure,
          ),
        });
      // GitHub asks to wait: nothing is wrong with what was chosen.
      else if (reason === 'GITHUB_RATE_LIMITED')
        setErrors({ root: t('github.rateLimited') });
      else if (violatedFields(failure).includes('agentRepos'))
        setErrors({ agentRepos: t('github.repoInvalid') });
      else if (violatedFields(failure).includes('defaultRepo'))
        setErrors({ repo: t('github.repoInvalid') });
      else
        setErrors({
          root:
            reason === 'GITHUB_UNREACHABLE'
              ? t('github.unreachable')
              : reason === 'GITHUB_SECRETS_NOT_CONFIGURED'
                ? t('github.secretsNotConfigured')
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
        <h2 className='text-base font-medium'>{t('github.connection')}</h2>
        {/* The same badge as the connection's card on Connections. */}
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
              ? 'github.state.off'
              : app.lastError
                ? 'github.state.error'
                : 'github.state.connected',
          )}
        </StatusBadge>
        {app.demo ? (
          <StatusBadge size='sm' tone='info'>
            {t('github.demo')}
          </StatusBadge>
        ) : null}
        {app.login ? (
          <span className='text-sm text-muted-foreground'>
            {t('github.account', { name: app.login })}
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
            <FieldDescription>{t('github.demoHint')}</FieldDescription>
          ) : null}
          <Field data-invalid={Boolean(errors.token)}>
            <FieldLabel htmlFor={`${FORM_ID}-token`}>
              {t('github.token')}
              {app.configured ? null : <RequiredMark />}
            </FieldLabel>
            <Input
              id={`${FORM_ID}-token`}
              type='password'
              autoComplete='new-password'
              disabled={!editable}
              value={token}
              placeholder={app.configured ? t('github.tokenSaved') : undefined}
              aria-invalid={errors.token ? true : undefined}
              onChange={(event) => setToken(event.target.value)}
            />
            <FieldError
              errors={[errors.token ? { message: errors.token } : undefined]}
            />
          </Field>
          {/* What the connection is for, each purpose under its own heading with the permissions it needs of the token. */}
          <PurposeHeading id='tasks' purpose='tasks' />
          <Field data-invalid={Boolean(errors.repo)}>
            <FieldLabel htmlFor={`${FORM_ID}-repo`}>
              {t('github.defaultRepo')}
            </FieldLabel>
            <RepoField
              id={`${FORM_ID}-repo`}
              disabled={!editable}
              value={defaultRepo}
              placeholder='owner/repository'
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
          <PurposeHeading id='agent-read' purpose='agentRead' />
          {/* The whole row, so its hint runs as wide as the purpose's hint above it; the list itself keeps a column's
              width (half the row less half the grid's gap), as the fields above have. */}
          <Field
            data-invalid={Boolean(errors.agentRepos)}
            className='sm:col-span-2'
          >
            <FieldLabel htmlFor={`${FORM_ID}-agent-repos`}>
              {t('github.agentRepos')}
            </FieldLabel>
            <FieldDescription>{t('github.agentReposHint')}</FieldDescription>
            <div className='sm:w-[calc(50%-0.75rem)]'>
              <AgentReposField
                id={`${FORM_ID}-agent-repos`}
                disabled={!editable}
                invalid={Boolean(errors.agentRepos)}
                value={agentRepos}
                options={repoOptions}
                adding={addingRepo}
                onAddingChange={(value) => {
                  setAddingRepo(value);
                  if (errors.agentRepos) setErrors({});
                }}
                onChange={(value) => {
                  setAgentRepos(value);
                  if (errors.agentRepos) setErrors({});
                }}
              />
            </div>
            {errors.agentRepos ? (
              <FieldError errors={[{ message: errors.agentRepos }]} />
            ) : null}
          </Field>
          {errors.root ? (
            <FieldError errors={[{ message: errors.root }]} />
          ) : null}
          {app.lastError ? (
            <FieldError
              errors={[
                {
                  message: t('github.lastError', { code: app.lastError }),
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
                  {t('github.save')}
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
                    {t('github.disconnect')}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {app.lastSyncAt ? (
              <p className='text-sm text-muted-foreground'>
                {t('github.lastSync', {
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
        target={{ name: 'GitHub', path: 'supportGithub' }}
        title={() => t('github.disconnectTitle')}
        description={t('github.disconnectDescription')}
        success={() => t('github.disconnected')}
        actionLabel={t('github.disconnect')}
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
 * The repositories to offer as the default: those of the token being typed, once typing pauses, or of the saved one.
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
            path: 'supportGithub/repositories',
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
    'supportGithub/repositories',
    !typed && saved ? mine : undefined,
  );
  if (typed) return mine ?? [];
  return saved ? savedList : [];
}

/**
 * One of the connection's two purposes, heading its fields: what it is for and what it needs of the token. Its `id` is
 * where the purpose's card on Connections opens the page (`#agent-read`).
 */
function PurposeHeading({
  id,
  purpose,
}: {
  readonly id: string;
  readonly purpose: 'tasks' | 'agentRead';
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div id={id} className='flex scroll-mt-20 flex-col gap-1 border-t pt-4'>
      <h3 className='text-sm font-medium'>
        {t(`github.purposes.${purpose}.title`)}
      </h3>
      <p className='text-sm text-muted-foreground'>
        {t(`github.purposes.${purpose}.hint`)}
      </p>
    </div>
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
  }>('supportGithub/webhookSetup');
  const setup = request.data?.data;
  if (!setup) return null;
  return (
    <section className={settingsCard}>
      <div className='flex flex-col gap-1.5'>
        <h2 className='text-base font-medium'>{t('github.webhook')}</h2>
        <p className='text-sm text-muted-foreground'>
          {t('github.webhookHint')}
        </p>
      </div>
      <div className={twoColumnFields}>
        <Field>
          <FieldLabel>{t('github.webhookUrl')}</FieldLabel>
          <SecretField
            value={`${window.location.origin}${setup.path}`}
            label={t('github.webhookUrl')}
          />
        </Field>
        <Field>
          <FieldLabel>{t('github.webhookSecret')}</FieldLabel>
          <SecretField value={setup.secret} label={t('github.webhookSecret')} />
        </Field>
      </div>
      <p className='text-sm text-muted-foreground'>
        {lastWebhookAt
          ? t('github.lastWebhook', { time: format.dateTime(lastWebhookAt) })
          : t('github.noWebhook')}
      </p>
    </section>
  );
}
