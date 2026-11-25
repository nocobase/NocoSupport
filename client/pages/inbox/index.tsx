import { useTranslation } from '@nocobase/i18n/client';
import { Settings2Icon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { InboxPage as InboxBlock } from '#extensions/nocobase-inbox/inbox-page';
import { Button } from '#components/ui/button';

import { supportInboxRegistry } from './registry.js';
import { supportInboxSource } from './source.js';

/**
 * Route `/inbox`, opened from the header beside the account menu (`header-button.tsx`): the UI Library's inbox block
 * with the support feature's source (each item's notice) and registry (a renderer per notification type). Everything
 * in it is a notification, an approval waiting on the viewer included.
 */
export default function InboxPage(): ReactElement {
  return (
    <InboxBlock
      source={supportInboxSource}
      registry={supportInboxRegistry}
      headerActions={<SettingsLink />}
      // No sentence under the title: page headers carry only the title.
      description={false}
    />
  );
}

/** On the heading, after Mark all as read: the way to the viewer's own notification choices (the notification plugin's
 * Personal settings › Notifications), named in words. */
function SettingsLink(): ReactElement {
  const { t } = useTranslation();
  return (
    <Button
      variant='ghost'
      render={<Link to='/me/notifications' />}
      nativeButton={false}
    >
      <Settings2Icon data-icon='inline-start' />
      {t('supportInbox.settingsLink')}
    </Button>
  );
}
