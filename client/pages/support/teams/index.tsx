import { useTranslation } from '@nocobase/i18n/client';
import { DownloadIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';

import { Button } from '#components/ui/button';
import { Field, FieldDescription, FieldLabel } from '#components/ui/field';
import { Switch } from '#components/ui/switch';

import { SecretField } from '../api-clients/secret-field.js';
import { useFileDownload } from '../attachments/download.js';
import { teamsSteps } from '../setup-guides.js';
import { settingsCard } from '../settings-layout.js';
import { useTicketFormat } from '../tickets/format.js';
import type { TeamsApp } from './types.js';

import { ConnectionForm } from '../im-channel/connection-form.js';
import {
  ImChannelSettingsPage,
  type ConnectionProps,
  type ChannelSettingsProps,
} from '../im-channel/settings-page.js';

const FORM_ID = 'teams-app-form';
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function TeamsPage(
  props: ChannelSettingsProps = {},
): ReactElement {
  const { t } = useTranslation();
  return (
    <ImChannelSettingsPage<TeamsApp>
      {...props}
      channel='teams'
      steps={() => teamsSteps(t)}
      form={AppForm}
    />
  );
}

function AppForm(props: ConnectionProps<TeamsApp>): ReactElement {
  const { t } = useTranslation();
  const { app, editable } = props;
  const [multiTenant, setMultiTenant] = useState(app.multiTenant);
  const validateGuid = (value: string) =>
    GUID.test(value) ? undefined : t('teams.guidInvalid');
  return (
    <>
      <ConnectionForm
        {...props}
        extraValues={{ multiTenant }}
        fields={[
          {
            name: 'appId',
            label: t('teams.appId'),
            initial: app.appId,
            required: t('teams.guidInvalid'),
            validate: validateGuid,
          },
          {
            name: 'appSecret',
            label: t('teams.appSecret'),
            required: t('teams.secretRequired'),
            secretPlaceholder: t('teams.secretSaved'),
          },
          {
            name: 'tenantId',
            label: t('teams.tenantId'),
            initial: app.tenantId,
            required: t('teams.guidInvalid'),
            hint: t('teams.tenantIdHint'),
            validate: validateGuid,
          },
        ]}
      >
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
      </ConnectionForm>
      {app.configured ? <Setup app={app} /> : null}
    </>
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
