import { useRealtimeTopic } from '@nocobase/app-client';
import {
  inboxKeys,
  useInboxRefresh,
} from '@nocobase/app-plugin-notification-in-app/client/inbox';
import { useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { Outlet, useLocation } from 'react-router';

import { AppNavigationBadgesContext } from '../../layouts/app-navigation-badges.js';
import { SUPPORT_INBOX_TOPIC, useInboxBadge } from './decisions.js';

/**
 * Above the staff shell (`client/routing/app-router.tsx`): gives the sidebar the Inbox entry's count of waiting
 * decisions (inbox design §3). The approval queue's topic `support:inbox` is watched here once, on every staff page,
 * and refreshes only the decisions; away from the inbox page the in-app plugin's refresh (its events, reconnect,
 * focus) is mounted here too, while on the inbox page the block mounts its own.
 */
export function InboxNavigationBadges(): ReactElement {
  const badges = useInboxBadge();
  const { pathname } = useLocation();
  const onInbox = pathname === '/inbox' || pathname.startsWith('/inbox/');
  return (
    <AppNavigationBadgesContext value={badges}>
      <DecisionsTopic />
      {onInbox ? null : <InboxRefresh />}
      <Outlet />
    </AppNavigationBadgesContext>
  );
}

/**
 * An approval entered or left my queue: the feed, its count and an open decision are read again. Only events refresh;
 * missed ones are recovered by the in-app refresh on reconnect, which covers every inbox query.
 */
function DecisionsTopic(): null {
  const queryClient = useQueryClient();
  useRealtimeTopic(SUPPORT_INBOX_TOPIC, () => {
    void queryClient.invalidateQueries({
      queryKey: [...inboxKeys.all, 'feed', 'approvals'],
    });
    void queryClient.invalidateQueries({
      queryKey: [...inboxKeys.all, 'approval'],
    });
  });
  return null;
}

function InboxRefresh(): null {
  useInboxRefresh();
  return null;
}
