import { ApiClientError, useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';
import { Outlet } from 'react-router';

import { markFormSaved } from '#components/discard-guard';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { ChannelTile } from '../channels/channel-tile.js';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { SecretField } from '../api-clients/secret-field.js';
import { DeleteDialog } from '../delete-dialog.js';
import { reasonOf, statusOf } from '../errors.js';
import { ConnectionBadge } from '../im-channel/connection-badge.js';
import { ConnectionsNote } from '../im-channel/connections-note.js';
import { SetupGuide } from '../setup-guide.js';
import { wechatSteps } from '../setup-guides.js';
import { ImAutoRepliesSection } from '../im-channel/auto-replies.js';
import {
  settingsCard,
  twoColumnFields,
  settingsPage,
} from '../settings-layout.js';
import { ImGroupsSection } from '../im-channel/groups-section.js';
import type { ImGroup, ImOutletContext } from '../im-channel/types.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';

const FORM_ID = 'wechat-app-form';

interface WechatApp {
  readonly configured: boolean;
  readonly enabled: boolean;
  readonly corpId: string | null;
  readonly locale: 'zh-CN' | 'en-US';
  readonly lastCallbackAt: string | null;
  readonly connection: { readonly state: string };
}

/** Route `/settings/wechat`: the app this deployment connects, and which customer is which contact. */
export default function WechatPage(): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'settings', id: 'support.wechat' },
    action: 'update',
  });
  const app = useListData<{ data: WechatApp }>('supportWechat');
  const groups = useListData<{ data: ImGroup[] }>('supportWechat/groups');
  const context: ImOutletContext = {
    reload: groups.reload,
    groups: groups.data?.data,
  };
  const current = app.data?.data;
  return (
    <>
      <PageContainer className={settingsPage}>
        <PageHeader
          compact
          media={<ChannelTile source='wechat' />}
          title={t('wechat.title')}
          description={t('wechat.description')}
        />
        {current ? (
          <SetupGuide
            standalone
            defaultOpen={!current.configured}
            steps={wechatSteps(t)}
          />
        ) : null}
        {app.error ? (
          <LoadError error={app.error} onRetry={app.reload} />
        ) : current ? (
          <>
            <AppForm
              key={String(current.configured)}
              app={current}
              editable={can.can}
              onSaved={app.reload}
            />
            {current.configured && can.can ? (
              <CallbackSetup lastCallbackAt={current.lastCallbackAt} />
            ) : null}
            {current.configured ? <Accounts editable={can.can} /> : null}
          </>
        ) : (
          <TableSkeleton />
        )}
        <ImGroupsSection
          request={groups}
          editable={can.can}
          base='supportWechat'
          title={t('wechat.groups')}
          hint={t('wechat.groupsHint')}
          showKind={false}
        />
        <ImAutoRepliesSection
          base='supportWechat'
          channel='wechat'
          personal
          editable={can.can}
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
  readonly app: WechatApp;
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [corpId, setCorpId] = useState(app.corpId ?? '');
  const [appSecret, setAppSecret] = useState('');
  // Disconnecting deletes the connection, and connecting asks for everything again.
  const [disconnecting, setDisconnecting] = useState(false);
  const [errors, setErrors] = useState<{
    corpId?: string;
    appSecret?: string;
    root?: string;
  }>({});
  const [busy, setBusy] = useState(false);

  async function save(): Promise<void> {
    const next = {
      corpId: corpId.trim() ? undefined : t('wechat.corpIdRequired'),
      appSecret:
        appSecret || app.configured ? undefined : t('wechat.secretRequired'),
    };
    if (next.corpId || next.appSecret) {
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.request({
        path: 'supportWechat',
        method: 'PUT',
        json: {
          corpId: corpId.trim(),
          ...(appSecret ? { appSecret } : {}),
          enabled: true,
        },
      });
      setAppSecret('');
      toaster.show({ type: 'success', title: t('wechat.saved') });
      // Saved: closing the drawer it may be in does not ask to discard it.
      markFormSaved(document.forms.namedItem(FORM_ID));
      onSaved();
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      setErrors({
        root:
          reason === 'WECHAT_REFUSED'
            ? refusal(failure, t)
            : reason === 'WECHAT_UNREACHABLE'
              ? t('wechat.unreachable')
              : reason === 'WECHAT_SECRETS_NOT_CONFIGURED'
                ? t('wechat.secretsNotConfigured')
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
        <h2 className='text-base font-medium'>{t('wechat.connection')}</h2>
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
          <Field data-invalid={Boolean(errors.corpId)}>
            <FieldLabel htmlFor={`${FORM_ID}-corp`}>
              {t('wechat.corpId')}
              <RequiredMark />
            </FieldLabel>
            <Input
              id={`${FORM_ID}-corp`}
              disabled={!editable}
              value={corpId}
              aria-invalid={errors.corpId ? true : undefined}
              onChange={(event) => setCorpId(event.target.value)}
            />
            <FieldError
              errors={[errors.corpId ? { message: errors.corpId } : undefined]}
            />
          </Field>
          <Field data-invalid={Boolean(errors.appSecret)}>
            <FieldLabel htmlFor={`${FORM_ID}-secret`}>
              {t('wechat.appSecret')}
              {app.configured ? null : <RequiredMark />}
            </FieldLabel>
            <Input
              id={`${FORM_ID}-secret`}
              type='password'
              autoComplete='new-password'
              disabled={!editable}
              value={appSecret}
              placeholder={app.configured ? t('wechat.secretSaved') : undefined}
              aria-invalid={errors.appSecret ? true : undefined}
              onChange={(event) => setAppSecret(event.target.value)}
            />
            <FieldError
              errors={[
                errors.appSecret ? { message: errors.appSecret } : undefined,
              ]}
            />
          </Field>
          {errors.root ? (
            <FieldError errors={[{ message: errors.root }]} />
          ) : null}
          {editable ? (
            <div className='flex flex-wrap gap-2'>
              <Button type='submit' disabled={busy}>
                {busy ? <Spinner data-icon='inline-start' /> : null}
                {t('wechat.save')}
              </Button>
              {app.configured ? (
                <Button
                  type='button'
                  variant='ghost'
                  className='text-destructive hover:text-destructive'
                  disabled={busy}
                  onClick={() => setDisconnecting(true)}
                >
                  {t('wechat.disconnect')}
                </Button>
              ) : null}
            </div>
          ) : null}
        </FieldGroup>
      </form>
      <DeleteDialog
        open={disconnecting}
        onOpenChange={setDisconnecting}
        target={{ name: t('wechat.title'), path: 'supportWechat' }}
        title={() => t('wechat.disconnectTitle')}
        description={t('wechat.disconnectDescription')}
        success={() => t('wechat.disconnected')}
        actionLabel={t('wechat.disconnect')}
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

function CallbackSetup({
  lastCallbackAt,
}: {
  readonly lastCallbackAt: string | null;
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const request = useListData<{
    data: {
      readonly path: string;
      readonly token: string;
      readonly encodingAesKey: string;
    } | null;
  }>('supportWechat/callbackSetup');
  const setup = request.data?.data;
  if (!setup) return null;
  return (
    <section className={settingsCard}>
      <div className='flex flex-col gap-1'>
        <h2 className='text-base font-medium'>{t('wechat.callback')}</h2>
        <p className='text-sm text-muted-foreground'>
          {t('wechat.callbackHint')}
        </p>
      </div>
      <div className={twoColumnFields}>
        {(
          [
            ['wechat.callbackUrl', `${window.location.origin}${setup.path}`],
            ['wechat.token', setup.token],
            ['wechat.encodingAesKey', setup.encodingAesKey],
          ] as const
        ).map(([label, value]) => (
          <Field key={label}>
            <FieldLabel>{t(label)}</FieldLabel>
            <SecretField value={value} label={t(label)} />
          </Field>
        ))}
      </div>
      <p className='text-sm text-muted-foreground'>
        {lastCallbackAt
          ? t('wechat.lastCallback', { time: format.dateTime(lastCallbackAt) })
          : t('wechat.noCallback')}
      </p>
    </section>
  );
}

function Accounts({ editable }: { readonly editable: boolean }): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const request = useListData<{
    data: { readonly openKfId: string; readonly name: string }[];
  }>('supportWechat/accounts');
  const [links, setLinks] = useState<Readonly<Record<string, string>>>({});

  async function getLink(openKfId: string): Promise<void> {
    try {
      const answer = await api.request<{ data: { url: string } }>({
        path: `supportWechat/accounts/${encodeURIComponent(openKfId)}/link`,
        method: 'POST',
      });
      setLinks((current) => ({ ...current, [openKfId]: answer.data.url }));
    } catch {
      toaster.show({ type: 'error', title: t('wechat.accountsFailed') });
    }
  }

  const accounts = request.data?.data;
  return (
    <section className={settingsCard}>
      <div className='flex flex-col gap-1'>
        <h2 className='text-base font-medium'>{t('wechat.accounts')}</h2>
        <p className='text-sm text-muted-foreground'>
          {t('wechat.accountsHint')}
        </p>
      </div>
      {request.error ? (
        <p className='text-sm text-destructive'>{t('wechat.accountsFailed')}</p>
      ) : accounts && !accounts.length ? (
        <p className='text-sm text-muted-foreground'>
          {t('wechat.noAccounts')}
        </p>
      ) : (
        accounts?.map(({ openKfId, name }) => (
          <div key={openKfId} className='flex flex-col gap-2'>
            <div className='flex items-center justify-between gap-2 text-sm'>
              <span>{name}</span>
              {editable && !links[openKfId] ? (
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => void getLink(openKfId)}
                >
                  {t('wechat.getLink')}
                </Button>
              ) : null}
            </div>
            {links[openKfId] ? (
              <SecretField value={links[openKfId]} label={name} />
            ) : null}
          </div>
        ))
      )}
    </section>
  );
}

/** With what code WeCom refused, as the server passes it on. */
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
  if (code === '60020') return t('wechat.ipNotTrusted');
  return t('wechat.refused', { code: typeof code === 'string' ? code : '—' });
}
