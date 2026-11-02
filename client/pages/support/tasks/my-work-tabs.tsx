import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { NavLink } from 'react-router';

import { buttonVariants } from '#components/ui/button';
import { cn } from 'cn';

import { useMyTasksAllowed } from './permissions.js';

/**
 * My tickets' two tabs, Tickets and Tasks (design §3.8): routes, so each keeps its own search; nothing carries across, the
 * two lists sharing no parameters. Hidden while the viewer may not see tasks, leaving the tickets alone.
 */
export function MyWorkTabs({
  basePath,
}: {
  /** `/my-tickets` as the router resolves it under the deployment base path. */
  readonly basePath: string;
}): ReactElement | null {
  const { t } = useTranslation();
  const { allowed } = useMyTasksAllowed();
  if (!allowed) return null;
  const tabClass = cn(
    buttonVariants({ variant: 'ghost', size: 'sm' }),
    'text-muted-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground',
  );
  return (
    <nav
      aria-label={t('myTickets.tabs.label')}
      className='flex flex-wrap gap-1 border-b pb-2'
    >
      <NavLink end className={tabClass} to={basePath}>
        {t('myTickets.tabs.tickets')}
      </NavLink>
      <NavLink className={tabClass} to={`${basePath}/tasks`}>
        {t('myTickets.tabs.tasks')}
      </NavLink>
    </nav>
  );
}
