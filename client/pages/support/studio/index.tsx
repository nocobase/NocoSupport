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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { DeleteDialog } from '../delete-dialog.js';
import { reasonOf, statusOf, violatedFields } from '../errors.js';
import type { GithubRepository } from '../github/remembered-repositories.js';
import { RepoField } from '../github/repo-field.js';
import { NocoStudioMark } from '../integrations/marks.js';
import { IntegrationTile } from '../integrations/integration-tile.js';
import { SetupGuide } from '../setup-guide.js';
import {
  settingsCard,
  twoColumnFields,
  settingsPage,
} from '../settings-layout.js';
import { studioSteps } from '../setup-guides.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';

const FORM_ID = 'studio-app-form';

interface StudioApp {
  readonly configured: boolean;
  readonly enabled: boolean;
  readonly server: string | null;
  readonly login: string | null;
  readonly defaultRepo: string | null;
  readonly defaultOwner: string | null;
  readonly lastSyncAt: string | null;
  readonly lastError: string | null;
  /** The demo dataset's connection, which plays Studio with a made-up project. */
  readonly demo: boolean;
}

/**
 * Route `/settings/integrations/studio`, under Integrations: the server and API key tasks reach NocoBase Studio with.
 * Studio sends no webhooks, so there is none to set up: the page says how soon a change there shows here instead.
 */
export default function StudioPage(): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'settings', id: 'support.studio' },
    action: 'update',
  });
  const app = useListData<{ data: StudioApp }>('supportStudio');
  return (
    <PageContainer className={settingsPage}>
      <PageHeader
        compact
        media={<IntegrationTile icon={NocoStudioMark} size='sm' />}
        title={t('studio.title')}
        description={t('studio.description')}
      />
      {app.data ? (
        <SetupGuide
          standalone
          defaultOpen={!app.data.data.configured}
          steps={studioSteps(t)}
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
    </PageContainer>
  );
}

function AppForm({
  app,
  editable,
  onSaved,
}: {
  readonly app: StudioApp;
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  // The demo's server is no one's to sign in to: a real connection starts from an empty one.
  const [server, setServer] = useState(app.demo ? '' : (app.server ?? ''));
  const [key, setKey] = useState('');
  const [defaultRepo, setDefaultRepo] = useState(app.defaultRepo ?? '');
  const [defaultOwner, setDefaultOwner] = useState(app.defaultOwner ?? '');
  const [disconnecting, setDisconnecting] = useState(false);
  const typedCredential = key.trim()
    ? { server: server.trim(), key: key.trim() }
    : null;
  const repoOptions = useStudioList<GithubRepository>(
    'supportStudio/repositories',
    typedCredential,
    editable && app.configured,
  );
  const people = useStudioList<StudioPerson>(
    'supportStudio/members',
    typedCredential,
    editable && app.configured,
  );
  const [errors, setErrors] = useState<{
    server?: string;
    key?: string;
    repo?: string;
    owner?: string;
    root?: string;
  }>({});
  const [busy, setBusy] = useState(false);

  // Nobody named first: the issue then belongs to the key's own person, which a service account's key has none of.
  const ownerItems = [
    { value: '', label: t('studio.defaultOwnerNone') },
    ...people.map((person) => ({
      value: person.id,
      label: person.email ? `${person.name} (${person.email})` : person.name,
    })),
    // Saved before the list has come, or no longer on Studio: still shown as what is set.
    ...(defaultOwner && !people.some((person) => person.id === defaultOwner)
      ? [{ value: defaultOwner, label: defaultOwner }]
      : []),
  ];

  async function save(): Promise<void> {
    // A first connection, or a key for the demo's, needs both.
    const fresh = !app.configured || (app.demo && key.trim() !== '');
    const missing = {
      ...(fresh && !server.trim()
        ? { server: t('studio.serverRequired') }
        : {}),
      ...(!app.configured && !key.trim()
        ? { key: t('studio.keyRequired') }
        : {}),
    };
    if (Object.keys(missing).length > 0) {
      setErrors(missing);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const saved = await api.request<{ data: StudioApp }>({
        path: 'supportStudio',
        method: 'PUT',
        json: {
          ...(server.trim() ? { server: server.trim() } : {}),
          ...(key ? { key } : {}),
          defaultRepo: defaultRepo.trim() || null,
          defaultOwner: defaultOwner || null,
        },
      });
      setKey('');
      setDefaultRepo(saved.data.defaultRepo ?? '');
      setDefaultOwner(saved.data.defaultOwner ?? '');
      toaster.show({ type: 'success', title: t('studio.saved') });
      onSaved();
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      if (reason === 'STUDIO_CREDENTIALS_REFUSED')
        setErrors({ key: t('studio.refused') });
      // What is wrong with the default project, under it.
      else if (
        reason === 'STUDIO_PROJECT_NOT_FOUND' ||
        violatedFields(failure).includes('defaultRepo')
      )
        setErrors({ repo: t('studio.repoNotFound') });
      else if (
        reason === 'STUDIO_OWNER_NOT_FOUND' ||
        violatedFields(failure).includes('defaultOwner')
      )
        setErrors({ owner: t('studio.ownerNotFound') });
      else if (violatedFields(failure).includes('server'))
        setErrors({ server: t('studio.serverInvalid') });
      else
        setErrors({
          root:
            reason === 'STUDIO_UNREACHABLE'
              ? t('studio.unreachable')
              : reason === 'STUDIO_SECRETS_NOT_CONFIGURED'
                ? t('studio.secretsNotConfigured')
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
        <h2 className='text-base font-medium'>{t('studio.connection')}</h2>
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
              ? 'studio.state.off'
              : app.lastError
                ? 'studio.state.error'
                : 'studio.state.connected',
          )}
        </StatusBadge>
        {app.demo ? (
          <StatusBadge size='sm' tone='info'>
            {t('studio.demo')}
          </StatusBadge>
        ) : null}
        {app.login ? (
          <span className='text-sm text-muted-foreground'>
            {/* A service account's made-up address, saved before its name was: said as what it is. */}
            {app.login.endsWith('@service.invalid')
              ? t('studio.serviceAccount')
              : t('studio.account', { name: app.login })}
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
            <FieldDescription>{t('studio.demoHint')}</FieldDescription>
          ) : null}
          <Field data-invalid={Boolean(errors.server)}>
            <FieldLabel htmlFor={`${FORM_ID}-server`}>
              {t('studio.server')}
              {app.configured ? null : <RequiredMark />}
            </FieldLabel>
            <Input
              id={`${FORM_ID}-server`}
              disabled={!editable}
              value={server}
              autoComplete='off'
              placeholder={t('studio.serverPlaceholder')}
              aria-invalid={errors.server ? true : undefined}
              onChange={(event) => setServer(event.target.value)}
            />
            <FieldError
              errors={[errors.server ? { message: errors.server } : undefined]}
            />
          </Field>
          <Field data-invalid={Boolean(errors.key)}>
            <FieldLabel htmlFor={`${FORM_ID}-key`}>
              {t('studio.key')}
              {app.configured ? null : <RequiredMark />}
            </FieldLabel>
            <Input
              id={`${FORM_ID}-key`}
              type='password'
              autoComplete='new-password'
              disabled={!editable}
              value={key}
              placeholder={app.configured ? t('studio.keySaved') : undefined}
              aria-invalid={errors.key ? true : undefined}
              onChange={(event) => setKey(event.target.value)}
            />
            <FieldError
              errors={[errors.key ? { message: errors.key } : undefined]}
            />
          </Field>
          <Field data-invalid={Boolean(errors.repo)}>
            <FieldLabel htmlFor={`${FORM_ID}-repo`}>
              {t('studio.defaultRepo')}
            </FieldLabel>
            <RepoField
              id={`${FORM_ID}-repo`}
              platform='studio'
              disabled={!editable}
              value={defaultRepo}
              placeholder={t('studio.defaultRepoPlaceholder')}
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
          <Field data-invalid={Boolean(errors.owner)}>
            <FieldLabel htmlFor={`${FORM_ID}-owner`}>
              {t('studio.defaultOwner')}
            </FieldLabel>
            <Select
              items={ownerItems}
              value={defaultOwner}
              disabled={!editable}
              onValueChange={(value: string | null) => {
                setDefaultOwner(value ?? '');
                if (errors.owner) setErrors({});
              }}
            >
              <SelectTrigger
                id={`${FORM_ID}-owner`}
                className='w-full'
                aria-invalid={errors.owner ? true : undefined}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {ownerItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <FieldDescription>{t('studio.defaultOwnerHint')}</FieldDescription>
            {errors.owner ? (
              <FieldError errors={[{ message: errors.owner }]} />
            ) : null}
          </Field>
          {errors.root ? (
            <FieldError errors={[{ message: errors.root }]} />
          ) : null}
          {app.lastError ? (
            <FieldError
              errors={[
                {
                  message: t('studio.lastError', { code: app.lastError }),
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
                  {t('studio.save')}
                </Button>
                {/* Rather than a switch that pauses it: disconnecting deletes the key, and connecting asks for it again. */}
                {app.configured ? (
                  <Button
                    type='button'
                    variant='ghost'
                    className='text-destructive hover:text-destructive'
                    disabled={busy}
                    onClick={() => setDisconnecting(true)}
                  >
                    {t('studio.disconnect')}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {app.configured ? (
              <p className='text-sm text-muted-foreground'>
                {t('studio.syncHint')}
                {app.lastSyncAt
                  ? ` ${t('studio.lastSync', {
                      time: format.dateTime(app.lastSyncAt),
                    })}`
                  : null}
              </p>
            ) : null}
          </div>
        </FieldGroup>
      </form>
      <DeleteDialog
        open={disconnecting}
        onOpenChange={setDisconnecting}
        target={{ name: 'NocoStudio', path: 'supportStudio' }}
        title={() => t('studio.disconnectTitle')}
        description={t('studio.disconnectDescription')}
        success={() => t('studio.disconnected')}
        actionLabel={t('studio.disconnect')}
        onDeleted={() => {
          setDisconnecting(false);
          onSaved();
        }}
        onUncertain={onSaved}
      />
    </section>
  );
}

/** One of Studio's people, who can own a new issue. */
interface StudioPerson {
  readonly id: string;
  readonly name: string;
  readonly email: string | null;
}

/**
 * A list to pick a default from (Studio's projects, or its people): those the key being typed sees, once typing pauses,
 * or the saved key's. Settings read them themselves, as what tasks use knows only the saved key, and only once it is
 * saved.
 */
function useStudioList<Item>(
  path: string,
  typedCredential: { readonly server: string; readonly key: string } | null,
  saved: boolean,
): readonly Item[] {
  // The typed credential as one value, so a change to either part reads again; '' for the saved one.
  const typed = typedCredential ? JSON.stringify(typedCredential) : '';
  const api = useApiClient();
  // Each answer with the credential it is for: '' for the saved one.
  const [answer, setAnswer] = useState<{
    readonly key: string;
    readonly list: readonly Item[];
  }>();
  useEffect(() => {
    if (!typed && !saved) return;
    let current = true;
    const timer = window.setTimeout(
      () => {
        api
          .request<{ data: readonly Item[] }>({
            path,
            method: 'POST',
            json: typed ? (JSON.parse(typed) as object) : {},
          })
          .then(
            (answered) => {
              if (current) setAnswer({ key: typed, list: answered.data });
            },
            // Only choices: what is not listed is refused on saving.
            () => {
              if (current) setAnswer({ key: typed, list: [] });
            },
          );
      },
      typed ? 400 : 0,
    );
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [api, path, typed, saved]);
  const mine = answer?.key === typed ? answer.list : undefined;
  if (typed) return mine ?? [];
  return saved ? (mine ?? []) : [];
}
