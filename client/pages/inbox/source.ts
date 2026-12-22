import type { ApiClient } from '@nocobase/app-client';
import type {
  InboxNotice,
  InboxSource,
} from '@nocobase/app-plugin-notification-in-app/client';

/** The realtime topic that tells a person their support notices changed. */
const SUPPORT_INBOX_TOPIC = 'support:inbox';

// The endpoint takes at most 100 ids, which is also the most items one page of the inbox holds.
const MAX_NOTICES = 100;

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
  return pages.flatMap(({ data }) => data);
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
 * (its type, subject and data). An approval asked of the viewer is a notice like any other: it is
 * decided on its own page, where Assigned to me lists the waiting ones.
 */
export const supportInboxSource: InboxSource = {
  id: 'support',
  async notices(notificationIds, { api, signal }) {
    if (notificationIds.length === 0) return [];
    return readNoticesIfAnswered(api, notificationIds, signal);
  },
  refreshTopics: [SUPPORT_INBOX_TOPIC],
};
