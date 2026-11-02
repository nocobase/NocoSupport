import { useApiClient, type ApiClient } from '@nocobase/app-client';
import { inboxKeys } from '@nocobase/app-plugin-notification-in-app/client/inbox';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useApprovalPermissions } from '../support/approvals/permissions.js';
import type { ApprovalSummary } from '../support/approvals/types.js';

/** The URL parameter of the decision the inbox shows (inbox design §4.3). */
export const APPROVAL_PARAM = 'approval';

/** The most waiting decisions the feed lists; beyond it, a line points to Assigned to me (inbox design §4.5). */
export const DECISIONS_CAP = 100;

/** What the approvals list answers for the decisions feed. */
export interface DecisionsPage {
  readonly data: readonly ApprovalSummary[];
  readonly meta: { readonly total: number };
}

/**
 * The approvals waiting on the viewer as approver, oldest submitted first (inbox design §5.1). Under the in-app plugin's
 * `inboxKeys.all`, so every inbox refresh (its realtime event, `support:inbox`, reconnect, focus) refetches it.
 */
export function decisionsQuery(api: ApiClient) {
  return {
    queryKey: [...inboxKeys.all, 'feed', 'approvals'] as const,
    queryFn: () =>
      api.request<DecisionsPage>({
        path: 'approvals',
        query: {
          view: 'approver',
          status: 'pending',
          sort: 'submittedAt',
          order: 'asc',
          pageSize: DECISIONS_CAP,
        },
      }),
  };
}

/** The block's options for a feed's query (`registry.ts` `useFeedItems`), so every observer of the key agrees. */
export const DECISIONS_QUERY_OPTIONS = {
  retry: false,
  staleTime: 30_000,
} as const;

/** The realtime topic the server publishes approval queue changes on, to the approver (server report). */
export const SUPPORT_INBOX_TOPIC = 'support:inbox';

/** Whether the viewer may decide approvals, and so has a decisions feed; `pending` while the grants load. */
export function useDecisionsAllowed(): {
  readonly allowed: boolean;
  readonly pending: boolean;
} {
  const permissions = useApprovalPermissions();
  return {
    allowed: !permissions.pending && permissions.views.includes('approver'),
    pending: permissions.pending,
  };
}

/**
 * The decisions query as the sidebar badge, the failure alert and the preselection read it: the same key, function
 * and options as the feed's observer. It runs only when the viewer may decide approvals.
 */
export function useDecisions(): {
  readonly query: UseQueryResult<DecisionsPage>;
  readonly allowed: boolean;
} {
  const api = useApiClient();
  const { allowed } = useDecisionsAllowed();
  const query = useQuery({
    ...decisionsQuery(api),
    ...DECISIONS_QUERY_OPTIONS,
    enabled: allowed,
  });
  return { query, allowed };
}

/**
 * The sidebar Inbox entry's count (inbox design §3): the approvals waiting on the viewer as approver, never unread
 * notifications. Nothing for people who may not decide approvals, while the grants load, or when the count failed.
 */
export function useInboxBadge(): Readonly<Record<string, number>> {
  const { query, allowed } = useDecisions();
  const total = allowed && !query.error ? (query.data?.meta.total ?? 0) : 0;
  return useMemo(() => ({ inbox: total }), [total]);
}
