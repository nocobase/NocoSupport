import { ApiClientError, useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { DownloadIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';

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
import { Switch } from '#components/ui/switch';
import { useListData } from '#hooks/use-list-data';

import { SecretField } from '../api-clients/secret-field.js';
import { useFileDownload } from '../attachments/download.js';
import { DeleteDialog } from '../delete-dialog.js';
import { reasonOf, statusOf } from '../errors.js';
import { ConnectionBadge } from '../im-channel/connection-badge.js';
import { ConnectionsNote } from '../im-channel/connections-note.js';
import { SetupGuide } from '../setup-guide.js';
import { teamsSteps } from '../setup-guides.js';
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
import { useTicketFormat } from '../tickets/format.js';
import type { TeamsApp } from './types.js';

const FORM_ID = 'teams-app-form';
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Route `/settings/teams`: the bot this deployment connects, and which channel is which company. */
export default function TeamsPage({
  inDrawer = false,
}: {
  /** Shown in a drawer over a page under Service > Channels (`ChannelSettingsDrawer`). */
  readonly inDrawer?: boolean;
} = {}): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'settings', id: 'support.teams' },
    action: 'update',
  });
  const app = useListData<{ data: TeamsApp }>('supportTeams');
  return (
    <>
      <PageContainer className={inDrawer ? SETTINGS_IN_DRAWER : settingsPage}>
        <PageHeader
          compact
          media={<ChannelTile source='teams' />}
          title={t('teams.title')}
          description={t('teams.description')}
        />
        {app.data ? (
          <SetupGuide
            standalone
            defaultOpen={!app.data.data.configured}
            steps={teamsSteps(t)}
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
            {app.data.data.configured ? <Setup app={app.data.data} /> : null}
          </>
        ) : (
          <TableSkeleton />
        )}
        <ImGroupsElsewhere provider='teams' title={t('teams.groups')} />
        <ImAutoRepliesSection
          base='supportTeams'
          channel='teams'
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
  readonly app: TeamsApp;
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [appId, setAppId] = useState(app.appId ?? '');
  const [appSecret, setAppSecret] = useState('');
  const [tenantId, setTenantId] = useState(app.tenantId ?? '');
  const [multiTenant, setMultiTenant] = useState(app.multiTenant);
  // Disconnecting deletes the connection, and connecting asks for everything again.
  const [disconnecting, setDisconnecting] = useState(false);
  const [errors, setErrors] = useState<{
    appId?: string;
    appSecret?: string;
    tenantId?: string;
    root?: string;
  }>({});
  const [busy, setBusy] = useState(false);

  async function save(): Promise<void> {
    const next = {
      appId: GUID.test(appId.trim()) ? undefined : t('teams.guidInvalid'),
      appSecret:
        appSecret || app.configured ? undefined : t('teams.secretRequired'),
      tenantId: GUID.test(tenantId.trim()) ? undefined : t('teams.guidInvalid'),
    };
    if (next.appId || next.appSecret || next.tenantId) {
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.request({
        path: 'supportTeams',
        method: 'PUT',
        json: {
          appId: appId.trim(),
          ...(appSecret ? { appSecret } : {}),
          tenantId: tenantId.trim(),
          multiTenant,
          enabled: true,
        },
      });
      setAppSecret('');
      toaster.show({ type: 'success', title: t('teams.saved') });
      // Saved: closing the drawer it may be in does not ask to discard it.
      markFormSaved(document.forms.namedItem(FORM_ID));
      onSaved();
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      setErrors({
        root:
          reason === 'TEAMS_CREDENTIALS_REFUSED'
            ? refusal(failure, t)
            : reason === 'TEAMS_UNREACHABLE'
              ? t('teams.unreachable')
              : reason === 'TEAMS_SECRETS_NOT_CONFIGURED'
                ? t('teams.secretsNotConfigured')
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
        <h2 className='text-base font-medium'>{t('teams.connection')}</h2>
        <ConnectionBadge state={app.connection.state} />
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
          <Field data-invalid={Boolean(errors.appId)}>
            <FieldLabel htmlFor={`${FORM_ID}-app-id`}>
              {t('teams.appId')}
              <RequiredMark />
            </FieldLabel>
            <Input
              id={`${FORM_ID}-app-id`}
              disabled={!editable}
              value={appId}
              aria-invalid={errors.appId ? true : undefined}
              onChange={(event) => setAppId(event.target.value)}
            />
            <FieldError
              errors={[errors.appId ? { message: errors.appId } : undefined]}
            />
          </Field>
          <Field data-invalid={Boolean(errors.appSecret)}>
            <FieldLabel htmlFor={`${FORM_ID}-secret`}>
              {t('teams.appSecret')}
              {app.configured ? null : <RequiredMark />}
            </FieldLabel>
            <Input
              id={`${FORM_ID}-secret`}
              type='password'
              autoComplete='new-password'
              disabled={!editable}
              value={appSecret}
              placeholder={app.configured ? t('teams.secretSaved') : undefined}
              aria-invalid={errors.appSecret ? true : undefined}
              onChange={(event) => setAppSecret(event.target.value)}
            />
            <FieldError
              errors={[
                errors.appSecret ? { message: errors.appSecret } : undefined,
              ]}
            />
          </Field>
          <Field data-invalid={Boolean(errors.tenantId)}>
            <FieldLabel htmlFor={`${FORM_ID}-tenant`}>
              {t('teams.tenantId')}
              <RequiredMark />
            </FieldLabel>
            <Input
              id={`${FORM_ID}-tenant`}
              disabled={!editable}
              value={tenantId}
              aria-invalid={errors.tenantId ? true : undefined}
              onChange={(event) => setTenantId(event.target.value)}
            />
            <FieldDescription>{t('teams.tenantIdHint')}</FieldDescription>
            <FieldError
              errors={[
                errors.tenantId ? { message: errors.tenantId } : undefined,
              ]}
            />
          </Field>
          <Field orientation='horizontal'>
            <Switch
              id={`${FORM_ID}-multi`}
              disabled={!editable}
              checked={multiTenant}
              onCheckedChange={setMultiTenant}
            />
            <div className='flex flex-col gap-1'>
              <FieldLabel htmlFor={`${FORM_ID}-multi`}>
                {t('teams.multiTenant')}
              </FieldLabel>
              <FieldDescription>{t('teams.multiTenantHint')}</FieldDescription>
            </div>
          </Field>
          {errors.root ? (
            <FieldError errors={[{ message: errors.root }]} />
          ) : null}
          {editable ? (
            <div className='flex flex-wrap gap-2'>
              <Button type='submit' disabled={busy}>
                {busy ? <Spinner data-icon='inline-start' /> : null}
                {t('teams.save')}
              </Button>
              {app.configured ? (
                <Button
                  type='button'
                  variant='ghost'
                  className='text-destructive hover:text-destructive'
                  disabled={busy}
                  onClick={() => setDisconnecting(true)}
                >
                  {t('teams.disconnect')}
                </Button>
              ) : null}
            </div>
          ) : null}
        </FieldGroup>
      </form>
      <DeleteDialog
        open={disconnecting}
        onOpenChange={setDisconnecting}
        target={{ name: t('teams.title'), path: 'supportTeams' }}
        title={() => t('teams.disconnectTitle')}
        description={t('teams.disconnectDescription')}
        success={() => t('teams.disconnected')}
        actionLabel={t('teams.disconnect')}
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

/** What has to be done on Microsoft's side once the bot is connected. */
function Setup({ app }: { readonly app: TeamsApp }): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const download = useFileDownload();
  return (
    <section className={settingsCard}>
      <Field>
        <FieldLabel>{t('teams.endpoint')}</FieldLabel>
        <SecretField
          value={`${window.location.origin}${app.messagingPath}`}
          label={t('teams.endpoint')}
        />
        <FieldDescription>{t('teams.endpointHint')}</FieldDescription>
        <FieldDescription>
          {app.lastActivityAt
            ? t('teams.lastActivity', {
                time: format.dateTime(app.lastActivityAt),
              })
            : t('teams.noActivity')}
        </FieldDescription>
      </Field>
      <Field>
        <FieldLabel>{t('teams.channelFiles')}</FieldLabel>
        <p className='text-sm'>
          {t(`teams.fileConsent.${app.fileConsent ?? 'notGranted'}`)}
        </p>
        <FieldDescription>{t('teams.siteAccessHint')}</FieldDescription>
      </Field>
      <Field>
        <FieldLabel>{t('teams.package')}</FieldLabel>
        <FieldDescription>{t('teams.packageHint')}</FieldDescription>
        <div>
          <Button
            type='button'
            variant='outline'
            onClick={() =>
              void download({
                filename: 'support-teams-app.zip',
                contentUrl: app.packagePath,
              })
            }
          >
            <DownloadIcon data-icon='inline-start' />
            {t('teams.download')}
          </Button>
        </div>
      </Field>
    </section>
  );
}

/** With what code Microsoft refused the sign-in, as the server passes it on. */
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
  return t('teams.refused', { code: typeof code === 'string' ? code : '—' });
}
