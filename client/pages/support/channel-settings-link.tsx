import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Settings2Icon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link, useLocation } from 'react-router';

import { Button } from '#components/ui/button';

/**
 * In a Channels page's header (mail, a channel's groups, forms): the channel's settings, where it is connected and
 * configured, in a drawer over the page (its `settings` route), for someone who may read them; nothing for anyone else.
 */
export function ChannelSettingsLink({
  settings,
}: {
  /** Its settings item, such as `support.feishu`. */
  readonly settings: string;
}): ReactElement | null {
  const { t } = useTranslation();
  const location = useLocation();
  const access = useCan({
    resource: { type: 'settings', id: settings },
    action: 'read',
  });
  if (!access.can) return null;
  return (
    // A quiet tool beside the list's others, as the task list's sort is: no ground or frame of its own.
    <Button
      variant='ghost'
      render={<Link to={{ pathname: 'settings', search: location.search }} />}
      nativeButton={false}
    >
      <Settings2Icon data-icon='inline-start' />
      {t('channelSettings.open')}
    </Button>
  );
}
