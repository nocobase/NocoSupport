import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link } from 'react-router';
import { SentenceGap } from '#components/sentence-gap';
import { textLink } from '../text-link.js';

/**
 * Under a chat channel's connection form: the connection is a row of System settings › Connections › All connections
 * (`@nocobase/app-plugin-connections`), where its credentials, test and runs are too. Shown to whoever may read that page.
 */
export function ConnectionsNote(): ReactElement | null {
  const { t } = useTranslation();
  const access = useCan({
    resource: { type: 'settings', id: 'connections' },
    action: 'read',
  });
  if (!access.can) return null;
  return (
    <p className='text-sm text-muted-foreground'>
      {t('imChannel.connectionsNote')}
      <SentenceGap />
      <Link to='/settings/connections' className={textLink}>
        {t('imChannel.connectionsLink')}
      </Link>
    </p>
  );
}
