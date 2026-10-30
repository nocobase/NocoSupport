import { useMemo } from 'react';

import {
  defaultInboxCategories,
  type InboxRegistry,
} from '#extensions/nocobase-inbox/registry';

import { approvalsFeed } from './feed.js';
import { useDecisionsAllowed } from './decisions.js';
import { supportRenderers } from './renderers/index.js';

/**
 * The inbox's contributors (inbox design §2.3): the block's two categories, the eight notification renderers, and the
 * approvals feed for people who may decide approvals.
 */
export function useSupportInboxRegistry(): InboxRegistry {
  const { allowed } = useDecisionsAllowed();
  return useMemo(
    () => ({
      renderers: supportRenderers,
      feeds: allowed ? [approvalsFeed] : [],
      categories: defaultInboxCategories,
    }),
    [allowed],
  );
}
