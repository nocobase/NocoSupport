import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { ChannelSettingsDrawer } from '../channel-settings-drawer.js';
import WhatsappPage from './index.js';

/** Route `settings` under the channel's page in Support > Channels: its settings page in a drawer. */
export default function WhatsappSettingsDrawer(): ReactElement {
  const { t } = useTranslation();
  return (
    <ChannelSettingsDrawer
      title={t('whatsapp.title')}
      pageTo='/settings/whatsapp'
    >
      <WhatsappPage inDrawer />
    </ChannelSettingsDrawer>
  );
}
