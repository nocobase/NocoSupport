import { ApiClientError, useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useState } from 'react';

import { markFormSaved } from '#components/discard-guard';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import { SETTINGS_IN_DRAWER } from '../channel-settings-drawer.js';
import { ChannelTile } from '../channels/channel-tile.js';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { DeleteDialog } from '../delete-dialog.js';
import { reasonOf, statusOf } from '../errors.js';
import { ConnectionBadge } from '../im-channel/connection-badge.js';
import { ConnectionsNote } from '../im-channel/connections-note.js';
import { SetupGuide } from '../setup-guide.js';
import { slackSteps } from '../setup-guides.js';
import { ImAutoRepliesSection } from '../im-channel/auto-replies.js';
import {
  settingsCard,
  twoColumnFields,
  settingsPage,
} from '../settings-layout.js';
import { ImGroupsElsewhere } from '../im-channel/groups-elsewhere.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { TableSkeleton } from '../skeletons.js';
import type { SlackApp } from './types.js';

const FORM_ID = 'slack-app-form';

/** Route `/settings/slack`: the app this deployment connects, and which channel is which company. */
export default function SlackPage({
  inDrawer = false,
}: {
  /** Shown in a drawer over a page under Service > Channels (`ChannelSettingsDrawer`). */
  readonly inDrawer?: boolean;
} = {}): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'settings', id: 'support.slack' },
    action: 'update',
  });
  const app = useListData<{ data: SlackApp }>('supportSlack');
  return (
    <>
      <PageContainer className={inDrawer ? SETTINGS_IN_DRAWER : settingsPage}>
        <PageHeader
          compact
          media={<ChannelTile source='slack' />}
          title={t('slack.title')}
          description={t('slack.description')}
        />
        {app.data ? (
          <SetupGuide
            standalone
            defaultOpen={!app.data.data.configured}
            steps={slackSteps(t)}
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
        <ImGroupsElsewhere provider='slack' title={t('slack.groups')} />
        <ImAutoRepliesSection
          base='supportSlack'
          channel='slack'
          editable={can.can}
        />
      </PageContainer>
    </>
  );
}

function AppForm({
  app,
  editable,
  onSaved,
}: {
  readonly app: SlackApp;
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [botToken, setBotToken] = useState('');
  const [appToken, setAppToken] = useState('');
  // Disconnecting deletes the connection, and connecting asks for everything again.
  const [disconnecting, setDisconnecting] = useState(false);
  const [errors, setErrors] = useState<{
    botToken?: string;
    appToken?: string;
    root?: string;
  }>({});
  const [busy, setBusy] = useState(false);

  // The connection comes up shortly after saving.
  useEffect(() => {
    if (app.connection.state !== 'connecting') return;
    const timer = window.setTimeout(onSaved, 2000);
    return () => window.clearTimeout(timer);
  }, [app.connection.state, onSaved]);

  async function save(): Promise<void> {
    const next = {
      botToken:
        botToken || app.configured ? undefined : t('slack.botTokenRequired'),
      appToken:
        appToken || app.configured ? undefined : t('slack.appTokenRequired'),
    };
    if (next.botToken || next.appToken) {
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.request({
        path: 'supportSlack',
        method: 'PUT',
        json: {
          ...(botToken ? { botToken } : {}),
          ...(appToken ? { appToken } : {}),
          enabled: true,
        },
      });
      setBotToken('');
      setAppToken('');
      toaster.show({ type: 'success', title: t('slack.saved') });
      // Saved: closing the drawer it may be in does not ask to discard it.
      markFormSaved(document.forms.namedItem(FORM_ID));
      onSaved();
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      setErrors({
        root:
          reason === 'SLACK_CREDENTIALS_REFUSED'
            ? refusal(failure, t)
            : reason === 'SLACK_UNREACHABLE'
              ? t('slack.unreachable')
              : reason === 'SLACK_SECRETS_NOT_CONFIGURED'
                ? t('slack.secretsNotConfigured')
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
        <h2 className='text-base font-medium'>{t('slack.connection')}</h2>
        <ConnectionBadge state={app.connection.state} />
        {app.botName ? (
          <span className='text-sm text-muted-foreground'>
            {t('slack.bot', { name: app.botName, team: app.teamName ?? '' })}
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
          {(
            [
              ['botToken', botToken, setBotToken, 'slack.botToken'],
              ['appToken', appToken, setAppToken, 'slack.appToken'],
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
                placeholder={app.configured ? t('slack.tokenSaved') : undefined}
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
          {app.connection.error ? (
            <FieldError errors={[{ message: app.connection.error }]} />
          ) : null}
          {editable ? (
            <div className='flex flex-wrap gap-2'>
              <Button type='submit' disabled={busy}>
                {busy ? <Spinner data-icon='inline-start' /> : null}
                {t('slack.save')}
              </Button>
              {app.configured ? (
                <Button
                  type='button'
                  variant='ghost'
                  className='text-destructive hover:text-destructive'
                  disabled={busy}
                  onClick={() => setDisconnecting(true)}
                >
                  {t('slack.disconnect')}
                </Button>
              ) : null}
            </div>
          ) : null}
        </FieldGroup>
      </form>
      <DeleteDialog
        open={disconnecting}
        onOpenChange={setDisconnecting}
        target={{ name: t('slack.title'), path: 'supportSlack' }}
        title={() => t('slack.disconnectTitle')}
        description={t('slack.disconnectDescription')}
        success={() => t('slack.disconnected')}
        actionLabel={t('slack.disconnect')}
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

/** Which token Slack refused, and with what code, as the server passes them on. */
function refusal(
  failure: unknown,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  const payload =
    failure instanceof ApiClientError
      ? (failure.payload as
          | {
              readonly error?: {
                readonly metadata?: {
                  readonly code?: unknown;
                  readonly field?: unknown;
                };
              };
            }
          | undefined)
      : undefined;
  const metadata = payload?.error?.metadata;
  return t('slack.refused', {
    field: t(
      metadata?.field === 'appToken' ? 'slack.appToken' : 'slack.botToken',
    ),
    code: typeof metadata?.code === 'string' ? metadata.code : '—',
  });
}
