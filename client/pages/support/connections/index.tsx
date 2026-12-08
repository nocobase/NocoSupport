import { usePageBreadcrumb } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, ReactNode } from 'react';
import { Link } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';

import { useSettingsHomeCrumb } from '../../settings/settings-crumb.js';
import { settingsPage } from '../settings-layout.js';
import { ChannelsSection } from '../channels/index.js';
import { NotificationsSection } from '../channel-notifications/section.js';
import {
  AgentSourcesSection,
  TaskIntegrationsSection,
} from '../integrations/index.js';
import {
  useAgentSourceAccess,
  useChannelAccess,
  useNotificationAccess,
  useTaskIntegrationAccess,
} from './access.js';
import { useScrollToHash } from './use-scroll-to-hash.js';

/** One purpose's connections under its heading, which says what they are for. */
function Group({
  id,
  title,
  description,
  children,
}: {
  /** Where a link to the group lands (`/settings/connections#tasks`). */
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className='flex scroll-mt-20 flex-col gap-4'
    >
      <div className='flex flex-col gap-1'>
        <h2 id={`${id}-title`} className='text-base font-medium'>
          {title}
        </h2>
        <p className='text-sm text-muted-foreground'>{description}</p>
      </div>
      {children}
    </section>
  );
}

/**
 * Route `/settings/connections`: everything that joins the support system to another one, on one page, grouped by what
 * the connection is for: where tickets come from, the team chats ticket events are posted to, the systems whose items
 * tasks follow, and what the agents may read. A connection with two purposes, as GitHub or Discord has, has a card in each group, each saying how that purpose stands and
 * opening the same page.
 *
 * It holds no setting of its own. Each card opens its page under that page's own permission, so the route asks for
 * none: a group shows to whoever may read something in it, and the page says access is denied to one who may read
 * nothing at all.
 */
export default function ConnectionsPage(): ReactElement {
  const { t } = useTranslation();
  // The group and its overview are one level, which the route trail would name twice.
  const settingsCrumb = useSettingsHomeCrumb();
  usePageBreadcrumb([settingsCrumb, { label: t('navigation.connections') }]);
  const channels = useChannelAccess();
  const tasks = useTaskIntegrationAccess();
  const agentRead = useAgentSourceAccess();
  const notifications = useNotificationAccess();
  // Every connection in one list, whatever it is for (`connectionsSettings`), under its own settings item.
  const all = useCan({
    resource: { type: 'settings', id: 'connections' },
    action: 'read',
  });
  const pending =
    channels.pending ||
    tasks.pending ||
    agentRead.pending ||
    notifications.pending ||
    all.isPending;
  // An old overview's address lands on its group (`legacy.tsx`), and a card elsewhere may name one.
  useScrollToHash(!pending);
  if (pending) return <PageContainer />;
  if (
    !channels.any &&
    !tasks.any &&
    !agentRead.any &&
    !notifications.any &&
    !all.can
  )
    return (
      <section className='grid min-h-[calc(100svh-4rem)] place-items-center px-6'>
        <section className='w-full max-w-lg space-y-3 text-center'>
          <h1 className='text-xl font-semibold'>{t('status.denied')}</h1>
          <p className='text-sm text-muted-foreground'>
            {t('status.deniedPage')}
          </p>
        </section>
      </section>
    );
  return (
    <PageContainer className={settingsPage}>
      <PageHeader
        title={t('navigation.connections')}
        description={t('connections.description')}
        titleActions={
          all.can ? (
            <Button
              variant='outline'
              nativeButton={false}
              render={<Link to='/settings/platform-connections' />}
            >
              {t('navigation.allConnections')}
            </Button>
          ) : null
        }
      />
      <div className='flex flex-col gap-10'>
        {channels.any ? (
          <Group
            id='channels'
            title={t('connections.groups.channels.title')}
            description={t('connections.groups.channels.description')}
          >
            <ChannelsSection access={channels} />
          </Group>
        ) : null}
        {notifications.any ? (
          <Group
            id='notifications'
            title={t('connections.groups.notifications.title')}
            description={t('connections.groups.notifications.description')}
          >
            <NotificationsSection access={notifications} />
          </Group>
        ) : null}
        {tasks.any ? (
          <Group
            id='tasks'
            title={t('connections.groups.tasks.title')}
            description={t('connections.groups.tasks.description')}
          >
            <TaskIntegrationsSection access={tasks} />
          </Group>
        ) : null}
        {agentRead.any ? (
          <Group
            id='agent-read'
            title={t('connections.groups.agentRead.title')}
            description={t('connections.groups.agentRead.description')}
          >
            <AgentSourcesSection access={agentRead} />
          </Group>
        ) : null}
      </div>
    </PageContainer>
  );
}
