import { useRealtimeTopic } from '@nocobase/app-client';
import {
  inboxKeys,
  useInboxRefresh,
} from '@nocobase/app-plugin-notification-in-app/client/inbox';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, type ReactElement } from 'react';
import { Outlet, useLocation } from 'react-router';

import { AppNavigationBadgesContext } from '../../layouts/app-navigation-badges.js';
import {
  APPROVAL_COUNT_KEY,
  useApprovalMenuBadge,
} from '../support/approvals/menu-count.js';
import { useChannelGroupBadges } from '../support/channel-groups/channels.js';
import { useFormRequestsBadge } from '../support/form-requests/pending-count.js';
import { usePendingMailBadge } from '../support/mail/pending-count.js';
import { useTaskMenuBadge } from '../support/tasks/menu-count.js';
import { useTicketMenuBadges } from '../support/tickets/menu-counts.js';
import { SUPPORT_INBOX_TOPIC, useInboxBadge } from './decisions.js';

/**
 * Above the staff shell (`client/routing/app-router.tsx`): gives the sidebar the Inbox entry's count of waiting
 * decisions (inbox design §3), the Pending mail entry's count, the tickets' counts, Tasks' count, Approvals' count and each group channel's. The approval queue's topic `support:inbox` is watched here once, on every staff page,
 * and refreshes only the decisions; away from the inbox page the in-app plugin's refresh (its events, reconnect,
 * focus) is mounted here too, while on the inbox page the block mounts its own.
 */
export function InboxNavigationBadges(): ReactElement {
  const inbox = useInboxBadge();
  // Also the Pending mail entry's count, so the sidebar has every count from one provider.
  const pendingMail = usePendingMailBadge();
  // And My tickets' and All tickets' views of work.
  const tickets = useTicketMenuBadges();
  // And Tasks' count of the viewer's tasks still to do.
  const tasks = useTaskMenuBadge();
  // And each group channel's entry, the messages waiting for a binding or failed there.
  const channelGroups = useChannelGroupBadges();
  // And the web form's entry, the requests waiting for a person.
  const formRequests = useFormRequestsBadge();
  // And Approvals' count of the decisions waiting on the viewer.
  const approvals = useApprovalMenuBadge();
  const badges = useMemo(
    () => ({
      ...inbox,
      ...pendingMail,
      ...tickets,
      ...tasks,
      ...channelGroups,
      ...formRequests,
      ...approvals,
    }),
    [
      inbox,
      pendingMail,
      tickets,
      tasks,
      channelGroups,
      formRequests,
      approvals,
    ],
  );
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
 * An approval entered or left my queue: the feed, its count, Approvals' count and an open decision are read again. Only events refresh;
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
    void queryClient.invalidateQueries({ queryKey: APPROVAL_COUNT_KEY });
  });
  return null;
}

function InboxRefresh(): null {
  useInboxRefresh();
  return null;
}
