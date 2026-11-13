import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { ChannelSettingsDrawer } from '../channel-settings-drawer.js';
import MailboxesPage from './mailboxes.js';

/** Route `settings` under pending mail: the support mailboxes in a drawer, adding and editing them over it. */
export default function MailSettingsDrawer(): ReactElement {
  const { t } = useTranslation();
  return (
    <ChannelSettingsDrawer
      title={t('mail.mailboxes')}
      pageTo='/settings/support-mailboxes'
    >
      <MailboxesPage inDrawer />
    </ChannelSettingsDrawer>
  );
}
