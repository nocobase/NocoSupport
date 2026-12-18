import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import { Button } from '#components/ui/button';
import { Field, FieldLabel } from '#components/ui/field';
import { useListData } from '#hooks/use-list-data';

import { SecretField } from '../api-clients/secret-field.js';
import { wechatSteps } from '../setup-guides.js';
import { settingsCard, twoColumnFields } from '../settings-layout.js';
import { useTicketFormat } from '../tickets/format.js';

import { ConnectionForm } from '../im-channel/connection-form.js';
import {
  ImChannelSettingsPage,
  type ConnectionProps,
  type ChannelSettingsProps,
} from '../im-channel/settings-page.js';

interface WechatApp {
  readonly configured: boolean;
  readonly enabled: boolean;
  readonly corpId: string | null;
  readonly locale: 'zh-CN' | 'en-US';
  readonly lastCallbackAt: string | null;
  readonly connection: { readonly state: string };
}

export default function WechatPage(
  props: ChannelSettingsProps = {},
): ReactElement {
  const { t } = useTranslation();
  return (
    <ImChannelSettingsPage<WechatApp>
      {...props}
      channel='wechat'
      steps={() => wechatSteps(t)}
      form={AppForm}
    />
  );
}

function AppForm(props: ConnectionProps<WechatApp>): ReactElement {
  const { t } = useTranslation();
  const { app, editable } = props;
  return (
    <>
      <ConnectionForm
        {...props}
        fields={[
          {
            name: 'corpId',
            label: t('wechat.corpId'),
            initial: app.corpId,
            required: t('wechat.corpIdRequired'),
          },
          {
            name: 'appSecret',
            label: t('wechat.appSecret'),
            required: t('wechat.secretRequired'),
            secretPlaceholder: t('wechat.secretSaved'),
          },
        ]}
      />
      {app.configured && editable ? (
        <CallbackSetup lastCallbackAt={app.lastCallbackAt} />
      ) : null}
      {app.configured ? <Accounts editable={editable} /> : null}
    </>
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
