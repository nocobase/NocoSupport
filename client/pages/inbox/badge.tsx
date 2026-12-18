import { useInboxRefresh } from '@nocobase/app-plugin-notification-in-app/client/inbox';
import { useMemo, type ReactElement } from 'react';
import { Outlet, useLocation } from 'react-router';

import { AppNavigationBadgesContext } from '../../layouts/app-navigation-badges.js';
import { useChannelGroupBadges } from '../support/channel-groups/channels.js';
import {
  useNavigationCounts,
  useNavigationCountsLive,
} from './navigation-counts.js';

/**
 * Above the staff shell (`client/routing/app-router.tsx`): gives the sidebar its counts — My tickets' and All
 * tickets' views of work, Tasks, Approvals, Pending mail, the web form's requests and Knowledge gaps, read together
 * in one request (`useNavigationCounts`) — and each group channel's. The events that change them are watched here
 * once, on every staff page (`useNavigationCountsLive`); away from the inbox page the in-app plugin's refresh (its
 * events, reconnect, focus) is mounted here too, while on the inbox page the block mounts its own.
 */
export function InboxNavigationBadges(): ReactElement {
  const counts = useNavigationCounts();
  useNavigationCountsLive();
  // And each group channel's entry, the messages waiting for a binding or failed there.
  const channelGroups = useChannelGroupBadges();
  const badges = useMemo(
    () => ({ ...counts, ...channelGroups }),
    [counts, channelGroups],
  );
  const { pathname } = useLocation();
  const onInbox = pathname === '/inbox' || pathname.startsWith('/inbox/');
  return (
    <AppNavigationBadgesContext value={badges}>
      {onInbox ? null : <InboxRefresh />}
      <Outlet />
    </AppNavigationBadgesContext>
  );
}

function InboxRefresh(): null {
  useInboxRefresh();
  return null;
}
