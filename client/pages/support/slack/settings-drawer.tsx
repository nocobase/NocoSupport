import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { ChannelSettingsDrawer } from '../channel-settings-drawer.js';
import SlackPage from './index.js';

/** Route `settings` under the channel's page in Service > Channels: its settings page in a drawer. */
export default function SlackSettingsDrawer(): ReactElement {
  const { t } = useTranslation();
  return (
    <ChannelSettingsDrawer title={t('slack.title')} pageTo='/settings/slack'>
      <SlackPage inDrawer />
    </ChannelSettingsDrawer>
  );
}
