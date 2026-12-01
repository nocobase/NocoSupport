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
import { ConnectionBadge } from '../im-channel/connection-badge.js';
import { ConnectionsNote } from '../im-channel/connections-note.js';
import { SetupGuide } from '../setup-guide.js';
import { discordSteps } from '../setup-guides.js';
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
import type { DiscordApp } from './types.js';

const FORM_ID = 'discord-app-form';
const ROLE_ID = /^\d{17,20}$/;

/** Route `/settings/discord`: the bot this deployment connects, and which channel is which company. */
export default function DiscordPage({
  inDrawer = false,
}: {
  /** Shown in a drawer over a page under Service > Channels (`ChannelSettingsDrawer`). */
  readonly inDrawer?: boolean;
} = {}): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'settings', id: 'support.discord' },
    action: 'update',
  });
  const app = useListData<{ data: DiscordApp }>('supportDiscord');
  return (
    <>
      <PageContainer className={inDrawer ? SETTINGS_IN_DRAWER : settingsPage}>
        <PageHeader
          compact
          media={<ChannelTile source='discord' />}
          title={t('discord.title')}
          description={t('discord.description')}
        />
        {app.data ? (
          <SetupGuide
            standalone
            defaultOpen={!app.data.data.configured}
            steps={discordSteps(t)}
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
        <ImGroupsElsewhere provider='discord' title={t('discord.groups')} />
        <ImAutoRepliesSection
          base='supportDiscord'
          channel='discord'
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
  readonly app: DiscordApp;
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [botToken, setBotToken] = useState('');
  const [staffRoles, setStaffRoles] = useState(app.staffRoleIds.join(', '));
  // Disconnecting deletes the connection, and connecting asks for everything again.
  const [disconnecting, setDisconnecting] = useState(false);
  const [errors, setErrors] = useState<{
    botToken?: string;
    staffRoles?: string;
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
    const staffRoleIds = staffRoles.split(/[\s,，]+/).filter(Boolean);
    const next = {
      botToken:
        botToken || app.configured ? undefined : t('discord.tokenRequired'),
      staffRoles: staffRoleIds.every((id) => ROLE_ID.test(id))
        ? undefined
        : t('discord.staffRolesInvalid'),
    };
    if (next.botToken || next.staffRoles) {
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.request({
        path: 'supportDiscord',
        method: 'PUT',
        json: {
          ...(botToken ? { botToken } : {}),
          staffRoleIds,
          enabled: true,
        },
      });
      setBotToken('');
      toaster.show({ type: 'success', title: t('discord.saved') });
      // Saved: closing the drawer it may be in does not ask to discard it.
      markFormSaved(document.forms.namedItem(FORM_ID));
      onSaved();
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      setErrors({
        root:
          reason === 'DISCORD_TOKEN_REFUSED'
            ? refusal(failure, t)
            : reason === 'DISCORD_INTENT_MISSING'
              ? t('discord.intentMissing')
              : reason === 'DISCORD_UNREACHABLE'
                ? t('discord.unreachable')
                : reason === 'DISCORD_SECRETS_NOT_CONFIGURED'
                  ? t('discord.secretsNotConfigured')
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
        <h2 className='text-base font-medium'>{t('discord.connection')}</h2>
        <ConnectionBadge state={app.connection.state} />
        {app.botName ? (
          <span className='text-sm text-muted-foreground'>
            {t('discord.bot', { name: app.botName })}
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
          <Field data-invalid={Boolean(errors.botToken)}>
            <FieldLabel htmlFor={`${FORM_ID}-token`}>
              {t('discord.token')}
              {app.configured ? null : <RequiredMark />}
            </FieldLabel>
            <Input
              id={`${FORM_ID}-token`}
              type='password'
              autoComplete='new-password'
              disabled={!editable}
              value={botToken}
              placeholder={app.configured ? t('discord.tokenSaved') : undefined}
              aria-invalid={errors.botToken ? true : undefined}
              onChange={(event) => setBotToken(event.target.value)}
            />
            <FieldError
              errors={[
                errors.botToken ? { message: errors.botToken } : undefined,
              ]}
            />
          </Field>
          <Field data-invalid={Boolean(errors.staffRoles)}>
            <FieldLabel htmlFor={`${FORM_ID}-roles`}>
              {t('discord.staffRoles')}
            </FieldLabel>
            <Input
              id={`${FORM_ID}-roles`}
              disabled={!editable}
              value={staffRoles}
              aria-invalid={errors.staffRoles ? true : undefined}
              onChange={(event) => setStaffRoles(event.target.value)}
            />
            <FieldDescription>{t('discord.staffRolesHint')}</FieldDescription>
            <FieldError
              errors={[
                errors.staffRoles ? { message: errors.staffRoles } : undefined,
              ]}
            />
          </Field>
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
                {t('discord.save')}
              </Button>
              {app.configured ? (
                <Button
                  type='button'
                  variant='ghost'
                  className='text-destructive hover:text-destructive'
                  disabled={busy}
                  onClick={() => setDisconnecting(true)}
                >
                  {t('discord.disconnect')}
                </Button>
              ) : null}
            </div>
          ) : null}
        </FieldGroup>
      </form>
      <DeleteDialog
        open={disconnecting}
        onOpenChange={setDisconnecting}
        target={{ name: t('discord.title'), path: 'supportDiscord' }}
        title={() => t('discord.disconnectTitle')}
        description={t('discord.disconnectDescription')}
        success={() => t('discord.disconnected')}
        actionLabel={t('discord.disconnect')}
        onDeleted={() => {
          setDisconnecting(false);
          onSaved();
        }}
        onUncertain={onSaved}
      />
      {app.configured ? <ConnectionsNote /> : null}
      {app.inviteUrl ? (
        <Field>
          <FieldLabel>{t('discord.invite')}</FieldLabel>
          <SecretField value={app.inviteUrl} label={t('discord.invite')} />
          <FieldDescription>{t('discord.inviteHint')}</FieldDescription>
        </Field>
      ) : null}
    </section>
  );
}

/** With what code Discord refused the token, as the server passes it on. */
function refusal(
  failure: unknown,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  const payload =
    failure instanceof ApiClientError
      ? (failure.payload as
          | {
              readonly error?: {
                readonly metadata?: { readonly code?: unknown };
              };
            }
          | undefined)
      : undefined;
  const code = payload?.error?.metadata?.code;
  return t('discord.refused', { code: typeof code === 'string' ? code : '—' });
}
