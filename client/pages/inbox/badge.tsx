import { useRealtimeTopic } from '@nocobase/app-client';
import { useInboxRefresh } from '@nocobase/app-plugin-notification-in-app/client/inbox';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, type ReactElement } from 'react';
import { Outlet, useLocation } from 'react-router';

import { AppHeaderActionsContext } from '../../layouts/app-header-actions.js';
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
import { InboxHeaderButton } from './header-button.js';

/** The realtime topic the server tells an approver on when an approval enters or leaves their queue. */
const SUPPORT_INBOX_TOPIC = 'support:inbox';

// One element for every render, so the header does not draw again with each count.
const HEADER_ACTIONS = <InboxHeaderButton />;

/**
 * Above the staff shell (`client/routing/app-router.tsx`): gives the header its Inbox button, with the count of unread
 * notifications, and the sidebar the Pending mail entry's count, the tickets' counts, Tasks' count, Approvals' count
 * and each group channel's. The approval queue's topic `support:inbox` is watched here once, on every staff page, and
 * refreshes Approvals' count; away from the inbox page the in-app plugin's refresh (its events, reconnect, focus) is
 * mounted here too, while on the inbox page the block mounts its own.
 */
export function InboxNavigationBadges(): ReactElement {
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
      ...pendingMail,
      ...tickets,
      ...tasks,
      ...channelGroups,
      ...formRequests,
      ...approvals,
    }),
    [pendingMail, tickets, tasks, channelGroups, formRequests, approvals],
  );
  const { pathname } = useLocation();
  const onInbox = pathname === '/inbox' || pathname.startsWith('/inbox/');
  return (
    <AppNavigationBadgesContext value={badges}>
      <AppHeaderActionsContext value={HEADER_ACTIONS}>
        <ApprovalQueueTopic />
        {onInbox ? null : <InboxRefresh />}
        <Outlet />
      </AppHeaderActionsContext>
    </AppNavigationBadgesContext>
  );
}

/**
 * An approval entered or left my queue: Approvals' count is read again. The notification that tells of it arrives
 * through the in-app plugin's own refresh; a missed event is made up by the count's own reading every minute.
 */
function ApprovalQueueTopic(): null {
  const queryClient = useQueryClient();
  useRealtimeTopic(SUPPORT_INBOX_TOPIC, () => {
    void queryClient.invalidateQueries({ queryKey: APPROVAL_COUNT_KEY });
  });
  return null;
}

function InboxRefresh(): null {
  useInboxRefresh();
  return null;
}
