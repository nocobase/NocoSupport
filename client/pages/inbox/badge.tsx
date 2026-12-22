import { useMemo, type ReactElement } from 'react';
import { Outlet } from 'react-router';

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
 * once, on every staff page (`useNavigationCountsLive`). The inbox's own refresh runs in the in-app plugin's header
 * badge, which is mounted for as long as the person is signed in.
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
  return (
    <AppNavigationBadgesContext value={badges}>
      <Outlet />
    </AppNavigationBadgesContext>
  );
}
