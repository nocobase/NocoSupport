import { defineInboxFeed } from '#extensions/nocobase-inbox/registry';

import type { ApprovalSummary } from '../support/approvals/types.js';
import { ApprovalsFeedDetail, ApprovalsFeedList } from './approvals-feed.js';
import {
  APPROVAL_PARAM,
  DECISIONS_QUERY_OPTIONS,
  decisionsQuery,
} from './decisions.js';

/**
 * Needs my decision as the inbox block's feed (inbox design §2, §4–5): the approvals waiting on the viewer as approver, from the
 * approvals list, not in-app items. Registered only for people who may decide approvals.
 */
export const approvalsFeed = defineInboxFeed<ApprovalSummary>({
  id: 'approvals',
  param: APPROVAL_PARAM,
  query: (api) => ({
    ...decisionsQuery(api),
    select: (data) =>
      (data as { readonly data: readonly ApprovalSummary[] }).data,
    // The To do count and the heading say how many wait, beyond the 100 listed (inbox design §4.5).
    total: (data) =>
      (data as { readonly meta: { readonly total: number } }).meta.total,
    staleTime: DECISIONS_QUERY_OPTIONS.staleTime,
  }),
  List: ApprovalsFeedList,
  Detail: ApprovalsFeedDetail,
});
