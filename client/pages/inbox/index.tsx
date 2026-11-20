import { useTranslation } from '@nocobase/i18n/client';
import { Settings2Icon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { InboxPage as InboxBlock } from '#extensions/nocobase-inbox/inbox-page';
import { Button } from '#components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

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
      listFooter={<ListFooter />}
      // No sentence under the title: page headers carry only the title.
      description={false}
    />
  );
}

/** Above the list: the way to Notification settings. */
function ListFooter(): ReactElement {
  const { t } = useTranslation();
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant='ghost'
            size='icon-sm'
            aria-label={t('supportInbox.settingsLink')}
            render={<Link to='/settings/notification-preferences' />}
            nativeButton={false}
          />
        }
      >
        <Settings2Icon />
      </TooltipTrigger>
      <TooltipContent side='bottom'>
        {t('supportInbox.settingsLink')}
      </TooltipContent>
    </Tooltip>
  );
}
