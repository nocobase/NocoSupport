import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { Button } from '#components/ui/button';

import { settingsCard } from '../settings-layout.js';
import type { ImGroupProvider } from './types.js';

/**
 * Where a group channel's groups went: binding them to companies is daily work, done on the channel's groups page under
 * Service > Channels, so a channel's settings keep only its connection and say where its groups are.
 */
export function ImGroupsElsewhere({
  provider,
  title,
}: {
  readonly provider: ImGroupProvider;
  /** What the channel calls its groups. */
  readonly title: string;
}): ReactElement {
  const { t } = useTranslation();
  const entry = t(`navigation.${provider}Groups`);
  return (
    <section className={settingsCard}>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div className='flex min-w-0 flex-col gap-1.5'>
          <h2 className='text-base font-medium'>{title}</h2>
          <p className='text-sm text-muted-foreground'>
            {t('imChannel.groupsElsewhere', { entry })}
          </p>
        </div>
        <Button
          variant='outline'
          render={<Link to={`/channel-groups/${provider}`} />}
          nativeButton={false}
        >
          {t('imChannel.openGroups', { entry })}
        </Button>
      </div>
    </section>
  );
}
