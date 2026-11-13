import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { ChannelSettingsDrawer } from '../channel-settings-drawer.js';
import DiscordPage from './index.js';

/** Route `settings` under the channel's page in Service > Channels: its settings page in a drawer. */
export default function DiscordSettingsDrawer(): ReactElement {
  const { t } = useTranslation();
  return (
    <ChannelSettingsDrawer
      title={t('discord.title')}
      pageTo='/settings/discord'
    >
      <DiscordPage inDrawer />
    </ChannelSettingsDrawer>
  );
}
