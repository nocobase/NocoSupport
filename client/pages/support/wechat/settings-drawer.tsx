import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { ChannelSettingsDrawer } from '../channel-settings-drawer.js';
import WechatPage from './index.js';

/** Route `settings` under the channel's page in Support > Channels: its settings page in a drawer. */
export default function WechatSettingsDrawer(): ReactElement {
  const { t } = useTranslation();
  return (
    <ChannelSettingsDrawer title={t('wechat.title')} pageTo='/settings/wechat'>
      <WechatPage inDrawer />
    </ChannelSettingsDrawer>
  );
}
