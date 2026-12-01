import { ApiClientError, useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useState } from 'react';

import { markFormSaved } from '#components/discard-guard';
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
import { SETTINGS_IN_DRAWER } from '../channel-settings-drawer.js';
import { ChannelTile } from '../channels/channel-tile.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { DeleteDialog } from '../delete-dialog.js';
import { reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { TableSkeleton } from '../skeletons.js';
import { ConnectionBadge } from '../im-channel/connection-badge.js';
import { ConnectionsNote } from '../im-channel/connections-note.js';
import { SetupGuide } from '../setup-guide.js';
import { feishuSteps } from '../setup-guides.js';
import { ImAutoRepliesSection } from '../im-channel/auto-replies.js';
import {
  settingsCard,
  twoColumnFields,
  settingsPage,
} from '../settings-layout.js';
import { ImGroupsElsewhere } from '../im-channel/groups-elsewhere.js';
import type { FeishuApp } from './types.js';

const FORM_ID = 'feishu-app-form';

/** Route `/settings/feishu`: the app this deployment connects, and which group is which company. */
export default function FeishuPage({
  inDrawer = false,
}: {
  /** Shown in a drawer over a page under Service > Channels (`ChannelSettingsDrawer`). */
  readonly inDrawer?: boolean;
} = {}): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'settings', id: 'support.feishu' },
    action: 'update',
  });
  const app = useListData<{ data: FeishuApp }>('supportFeishu');
  return (
    <>
      <PageContainer className={inDrawer ? SETTINGS_IN_DRAWER : settingsPage}>
        <PageHeader
          compact
          media={<ChannelTile source='feishu' />}
          title={t('feishu.title')}
          description={t('feishu.description')}
        />
        {app.data ? (
          <SetupGuide
            standalone
            defaultOpen={!app.data.data.configured}
            steps={feishuSteps(t, app.data.data.domain)}
          />
        ) : null}
        {app.error ? (
          <LoadError error={app.error} onRetry={app.reload} />
        ) : app.data ? (
          <AppForm
            key={app.data.data.appId ?? 'new'}
            app={app.data.data}
            editable={can.can}
            onSaved={app.reload}
          />
        ) : (
          <TableSkeleton />
        )}
        <ImGroupsElsewhere provider='feishu' title={t('feishu.groups')} />
        <ImAutoRepliesSection
          base='supportFeishu'
          channel='feishu'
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
  readonly app: FeishuApp;
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [appId, setAppId] = useState(app.appId ?? '');
  const [appSecret, setAppSecret] = useState('');
  const [domain, setDomain] = useState(app.domain);
  // Rather than a switch that pauses it: disconnecting deletes the secret, and connecting asks for it again.
  const [disconnecting, setDisconnecting] = useState(false);
  const [errors, setErrors] = useState<{
    appId?: string;
    appSecret?: string;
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
      appId: appId.trim() ? undefined : t('feishu.appIdRequired'),
      appSecret:
        appSecret || app.configured ? undefined : t('feishu.appSecretRequired'),
    };
    if (next.appId || next.appSecret) {
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.request({
        path: 'supportFeishu',
        method: 'PUT',
        json: {
          appId: appId.trim(),
          ...(appSecret ? { appSecret } : {}),
          domain,
          enabled: true,
        },
      });
      setAppSecret('');
      toaster.show({ type: 'success', title: t('feishu.saved') });
      // Saved: closing the drawer it may be in does not ask to discard it.
      markFormSaved(document.forms.namedItem(FORM_ID));
      onSaved();
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      setErrors({
        root:
          reason === 'FEISHU_CREDENTIALS_REFUSED'
            ? t('feishu.refused', { code: codeOf(failure) })
            : reason === 'FEISHU_UNREACHABLE'
              ? t('feishu.unreachable')
              : reason === 'FEISHU_SECRETS_NOT_CONFIGURED'
                ? t('feishu.secretsNotConfigured')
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
        <h2 className='text-base font-medium'>{t('feishu.connection')}</h2>
        <ConnectionBadge state={app.connection.state} />
        {app.demo ? (
          <StatusBadge size='sm' tone='info'>
            {t('feishu.demo')}
          </StatusBadge>
        ) : null}
        {app.botName ? (
          <span className='text-sm text-muted-foreground'>
            {t('feishu.bot', { name: app.botName })}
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
            <FieldDescription>{t('feishu.demoHint')}</FieldDescription>
          ) : null}
          <Field data-invalid={Boolean(errors.appId)}>
            <FieldLabel htmlFor={`${FORM_ID}-id`}>
              {t('feishu.appId')}
              <RequiredMark />
            </FieldLabel>
            <Input
              id={`${FORM_ID}-id`}
              autoComplete='off'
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
              {t('feishu.appSecret')}
              {app.configured ? null : <RequiredMark />}
            </FieldLabel>
            <Input
              id={`${FORM_ID}-secret`}
              type='password'
              autoComplete='new-password'
              disabled={!editable}
              value={appSecret}
              placeholder={
                app.configured ? t('feishu.appSecretSaved') : undefined
              }
              aria-invalid={errors.appSecret ? true : undefined}
              onChange={(event) => setAppSecret(event.target.value)}
            />
            <FieldError
              errors={[
                errors.appSecret ? { message: errors.appSecret } : undefined,
              ]}
            />
          </Field>
          <Field>
            <FieldLabel>{t('feishu.domain')}</FieldLabel>
            <Select
              value={domain}
              disabled={!editable}
              items={{
                feishu: t('feishu.domains.feishu'),
                lark: t('feishu.domains.lark'),
              }}
              onValueChange={(value) => {
                if (value === 'feishu' || value === 'lark') setDomain(value);
              }}
            >
              <SelectTrigger aria-label={t('feishu.domain')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='feishu'>
                  {t('feishu.domains.feishu')}
                </SelectItem>
                <SelectItem value='lark'>{t('feishu.domains.lark')}</SelectItem>
              </SelectContent>
            </Select>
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
                {t('feishu.save')}
              </Button>
              {app.configured ? (
                <Button
                  type='button'
                  variant='ghost'
                  className='text-destructive hover:text-destructive'
                  disabled={busy}
                  onClick={() => setDisconnecting(true)}
                >
                  {t('feishu.disconnect')}
                </Button>
              ) : null}
            </div>
          ) : null}
        </FieldGroup>
      </form>
      <DeleteDialog
        open={disconnecting}
        onOpenChange={setDisconnecting}
        target={{ name: t('feishu.title'), path: 'supportFeishu' }}
        title={() => t('feishu.disconnectTitle')}
        description={t('feishu.disconnectDescription')}
        success={() => t('feishu.disconnected')}
        actionLabel={t('feishu.disconnect')}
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

/** Feishu's own code for a refusal, as the server passes it on. */
function codeOf(failure: unknown): string {
  if (!(failure instanceof ApiClientError)) return '—';
  const payload = failure.payload as
    | { readonly error?: { readonly metadata?: { readonly code?: unknown } } }
    | undefined;
  const code = payload?.error?.metadata?.code;
  return typeof code === 'string' ? code : '—';
}
