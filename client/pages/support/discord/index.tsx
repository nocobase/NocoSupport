import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { Field, FieldDescription, FieldLabel } from '#components/ui/field';

import { SecretField } from '../api-clients/secret-field.js';
import { discordSteps } from '../setup-guides.js';
import type { DiscordApp } from './types.js';

import { ConnectionForm } from '../im-channel/connection-form.js';
import {
  ImChannelSettingsPage,
  type ConnectionProps,
  type ChannelSettingsProps,
} from '../im-channel/settings-page.js';

const ROLE_ID = /^\d{17,20}$/;

const roleIds = (value: string) => value.split(/[\s,，]+/).filter(Boolean);

export default function DiscordPage(
  props: ChannelSettingsProps = {},
): ReactElement {
  const { t } = useTranslation();
  return (
    <ImChannelSettingsPage<DiscordApp>
      {...props}
      channel='discord'
      steps={() => discordSteps(t)}
      form={AppForm}
    />
  );
}

function AppForm(props: ConnectionProps<DiscordApp>): ReactElement {
  const { t } = useTranslation();
  const { app } = props;
  return (
    <ConnectionForm
      {...props}
      summary={app.botName ? t('discord.bot', { name: app.botName }) : null}
      refreshConnecting
      footer={
        app.inviteUrl ? (
          <Field>
            <FieldLabel>{t('discord.invite')}</FieldLabel>
            <SecretField value={app.inviteUrl} label={t('discord.invite')} />
            <FieldDescription>{t('discord.inviteHint')}</FieldDescription>
          </Field>
        ) : null
      }
      fields={[
        {
          name: 'botToken',
          label: t('discord.token'),
          required: t('discord.tokenRequired'),
          secretPlaceholder: t('discord.tokenSaved'),
        },
        {
          name: 'staffRoleIds',
          label: t('discord.staffRoles'),
          initial: app.staffRoleIds.join(', '),
          hint: t('discord.staffRolesHint'),
          serialize: roleIds,
          validate: (value) =>
            roleIds(value).every((id) => ROLE_ID.test(id))
              ? undefined
              : t('discord.staffRolesInvalid'),
        },
      ]}
    />
  );
}
