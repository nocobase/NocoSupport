import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { ChannelSettingsDrawer } from '../channel-settings-drawer.js';
import WebFormPage from './index.js';

/** Route `settings` under the channel's page in Service > Channels: its settings page in a drawer. */
export default function WebFormSettingsDrawer(): ReactElement {
  const { t } = useTranslation();
  return (
    <ChannelSettingsDrawer
      title={t('webForm.title')}
      pageTo='/settings/web-form'
    >
      <WebFormPage inDrawer />
    </ChannelSettingsDrawer>
  );
}
