import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { slackSteps } from '../setup-guides.js';
import type { SlackApp } from './types.js';

import { ConnectionForm } from '../im-channel/connection-form.js';
import {
  ImChannelSettingsPage,
  type ConnectionProps,
  type ChannelSettingsProps,
} from '../im-channel/settings-page.js';

export default function SlackPage(
  props: ChannelSettingsProps = {},
): ReactElement {
  const { t } = useTranslation();
  return (
    <ImChannelSettingsPage<SlackApp>
      {...props}
      channel='slack'
      steps={() => slackSteps(t)}
      form={AppForm}
    />
  );
}

function AppForm(props: ConnectionProps<SlackApp>): ReactElement {
  const { t } = useTranslation();
  const { app } = props;
  return (
    <ConnectionForm
      {...props}
      summary={
        app.botName
          ? t('slack.bot', { name: app.botName, team: app.teamName ?? '' })
          : null
      }
      refreshConnecting
      fields={[
        {
          name: 'botToken',
          label: t('slack.botToken'),
          required: t('slack.botTokenRequired'),
          secretPlaceholder: t('slack.tokenSaved'),
        },
        {
          name: 'appToken',
          label: t('slack.appToken'),
          required: t('slack.appTokenRequired'),
          secretPlaceholder: t('slack.tokenSaved'),
        },
      ]}
    />
  );
}
