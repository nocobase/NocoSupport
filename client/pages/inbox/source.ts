import type { ApiClient } from '@nocobase/app-client';
import {
  entriesOf,
  fetchInbox,
  type InboxItem,
  type InboxNotice,
  type InboxSource,
} from '@nocobase/app-plugin-notification-in-app/client';

import { NOTICE_SOURCE } from './renderers/data.js';

/** The category approval notices are sent in (`server/support/notification-kinds.ts`). */
const APPROVALS_CATEGORY = 'support-approvals';

/** The realtime topic that tells a person their notices changed, such as an approval decided or withdrawn. */
const SUPPORT_INBOX_TOPIC = 'support:inbox';

// The endpoint takes at most 100 ids, which is also the most items one page of the inbox holds.
const MAX_NOTICES = 100;

// Approval items keep piling up while the ones still waiting are recent: the newest pages are read, not every item.
const WAITING_PAGES = 3;

async function readNotices(
  api: ApiClient,
  notificationIds: readonly string[],
  signal?: AbortSignal,
): Promise<InboxNotice[]> {
  const chunks: string[][] = [];
  for (let index = 0; index < notificationIds.length; index += MAX_NOTICES)
    chunks.push(notificationIds.slice(index, index + MAX_NOTICES));
  const pages = await Promise.all(
    chunks.map((ids) =>
      api.request<{ data: InboxNotice[] }>({
        path: 'inbox/notices',
        query: { ids: ids.join(',') },
        signal,
      }),
    ),
  );
  // An approval asked of the viewer waits on them until it is decided or withdrawn, which settles its notice.
  return pages
    .flatMap(({ data }) => data)
    .map((notice) =>
      notice.source === NOTICE_SOURCE && notice.type === 'approvalRequested'
        ? { ...notice, kind: 'decision' }
        : notice,
    );
}

/**
 * Without its notice an item still shows, as the server worded it, so a failed read never keeps the inbox from loading;
 * the next refresh asks again.
 */
async function readNoticesIfAnswered(
  api: ApiClient,
  notificationIds: readonly string[],
  signal?: AbortSignal,
): Promise<InboxNotice[]> {
  try {
    return await readNotices(api, notificationIds, signal);
  } catch (error: unknown) {
    if (signal?.aborted) throw error;
    return [];
  }
}

/**
 * What the support feature adds to the in-app items (inbox design §2.3): each item's notice from `GET /inbox/notices`
 * (its type, subject and data), and the approvals waiting on the viewer, which the Pending view lists. They are decided
 * on their own page.
 */
export const supportInboxSource: InboxSource = {
  id: 'support',
  async notices(notificationIds, { api, signal }) {
    if (notificationIds.length === 0) return [];
    return readNoticesIfAnswered(api, notificationIds, signal);
  },
  async waiting(_subject, { api, signal }) {
    const items: InboxItem[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < WAITING_PAGES; page += 1) {
      const answer = await fetchInbox(
        api,
        { category: APPROVALS_CATEGORY, pageSize: MAX_NOTICES, pageToken },
        signal,
      );
      items.push(...answer.data);
      pageToken = answer.nextPageToken;
      if (!pageToken) break;
    }
    if (items.length === 0) return [];
    const notices = await readNoticesIfAnswered(
      api,
      items.map((item) => item.notificationId),
      signal,
    );
    return entriesOf(items, notices).filter(
      ({ notice }) => notice?.kind === 'decision' && !notice.resolvedAt,
    );
  },
  refreshTopics: [SUPPORT_INBOX_TOPIC],
};
