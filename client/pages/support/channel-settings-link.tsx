import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Settings2Icon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { Button } from '#components/ui/button';

/**
 * In a Channels page's header (mail, a channel's groups, forms): the channel's settings, where it is connected and
 * configured, for someone who may read them; nothing for anyone else.
 */
export function ChannelSettingsLink({
  to,
  settings,
}: {
  /** The settings page, such as `/settings/feishu`. */
  readonly to: string;
  /** Its settings item, such as `support.feishu`. */
  readonly settings: string;
}): ReactElement | null {
  const { t } = useTranslation();
  const access = useCan({
    resource: { type: 'settings', id: settings },
    action: 'read',
  });
  if (!access.can) return null;
  return (
    <Button variant='outline' render={<Link to={to} />} nativeButton={false}>
      <Settings2Icon data-icon='inline-start' />
      {t('channelSettings.open')}
    </Button>
  );
}
