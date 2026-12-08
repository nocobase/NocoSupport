import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { SentenceGap } from '#components/sentence-gap';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Card } from '#components/ui/card';
import { useListData } from '#hooks/use-list-data';

import type { NotificationAccess } from '../connections/access.js';
import { connectionCards } from '../connections/layout.js';
import { TicketChannelIcon } from '../tickets/channel.js';
import {
  type ChannelNotificationPlatform,
  type ChannelNotificationRule,
  RULES_PATH,
} from './types.js';

/** The platforms the notifications group shows, each with the connection platforms whose rules it counts. */
const PLATFORMS = {
  discord: ['discord', 'discord-webhook'],
  feishu: ['feishu'],
  slack: ['slack'],
} as const satisfies Record<string, readonly ChannelNotificationPlatform[]>;

type NotificationPlatform = keyof typeof PLATFORMS;

/**
 * One platform's card in the notifications group: how many of the enabled push rules post there (or that its rules are
 * all off, or that it has none), and a button to the push settings, where they are set up. A rule whose connection is
 * gone counts for no platform.
 */
function PlatformCard({
  platform,
  rules,
  failed,
  onRetry,
  editable,
}: {
  readonly platform: NotificationPlatform;
  /** Undefined until the rules are read. */
  readonly rules: readonly ChannelNotificationRule[] | undefined;
  readonly failed: boolean;
  readonly onRetry: () => void;
  readonly editable: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const platforms: readonly ChannelNotificationPlatform[] = PLATFORMS[platform];
  const own = rules?.filter(
    (rule) =>
      rule.connection !== null && platforms.includes(rule.connection.platform),
  );
  const count = own?.filter((rule) => rule.enabled).length;
  // Rules there, all switched off: it is set up, and nothing posts.
  const off = count === 0 && own !== undefined && own.length > 0;
  const name = t(`tickets.source.${platform}`);
  let action = t('integrations.manage');
  if (!editable) action = t('integrations.view');
  else if (count === 0 && !off) action = t('integrations.setUp');
  return (
    <li>
      <Card className='h-full gap-3 px-4'>
        <div className='flex items-center gap-3'>
          <span className='flex size-10 shrink-0 items-center justify-center rounded-lg border bg-background'>
            <TicketChannelIcon source={platform} className='size-5' colored />
          </span>
          <span className='min-w-0 truncate font-medium'>{name}</span>
          {count !== undefined && !failed ? (
            <span className='ml-auto shrink-0'>
              <StatusBadge tone={count > 0 ? 'success' : 'neutral'} size='sm'>
                {count > 0
                  ? t('connections.notifications.rules', { count })
                  : off
                    ? t('connections.notifications.off')
                    : t('connections.notifications.none')}
              </StatusBadge>
            </span>
          ) : null}
        </div>
        <p className='text-sm text-muted-foreground'>
          {t(`connections.notifications.${platform}.description`)}
          {failed ? (
            <>
              <SentenceGap />
              <span className='text-destructive'>
                {t('integrations.failed')}
              </span>
              <SentenceGap />
              <Button type='button' variant='ghost' size='xs' onClick={onRetry}>
                {t('status.retry')}
              </Button>
            </>
          ) : null}
        </p>
        <Button
          variant='outline'
          className='mt-auto w-full'
          nativeButton={false}
          // Discord, Feishu and Slack have a card among the ticket channels too: the purpose tells them apart to a screen reader.
          aria-label={`${action} ${name}: ${t('connections.groups.notifications.title')}`}
          render={<Link to='/settings/channel-notifications' />}
        >
          {action}
        </Button>
      </Card>
    </li>
  );
}

/**
 * The notifications group of the Connections page: the team chats ticket events are posted to, one card per platform,
 * each opening the push settings. Discord, Feishu and Slack also take tickets, so they have a card among the ticket channels
 * as well.
 */
export function NotificationsSection({
  access,
}: {
  readonly access: NotificationAccess;
}): ReactElement {
  const request = useListData<{ data: ChannelNotificationRule[] }>(RULES_PATH);
  const rules = request.data?.data;
  const failed = Boolean(request.error) && !rules;
  return (
    <ul className={connectionCards}>
      {(Object.keys(PLATFORMS) as NotificationPlatform[]).map((platform) => (
        <PlatformCard
          key={platform}
          platform={platform}
          rules={rules}
          failed={failed}
          onRetry={request.reload}
          editable={access.editable}
        />
      ))}
    </ul>
  );
}
