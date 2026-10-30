import type { InboxNotice } from '#extensions/nocobase-inbox/model';
import type { InboxSource } from '#extensions/nocobase-inbox/source';

/**
 * What the support feature adds to the in-app items (inbox design §2.3): each item's notice from `GET /inbox/notices`
 * (its type, subject and data). No `waiting` or `pending`: decisions are the approvals feed, which the block counts
 * itself; the approval queue's realtime topic is watched once for the whole staff shell (`badge.tsx`).
 */
export const supportInboxSource: InboxSource = {
  id: 'support',
  async notices(notificationIds, { api, signal }) {
    if (notificationIds.length === 0) return [];
    // The endpoint takes at most 100 ids; the block asks for every loaded item's, 25 a page.
    const chunks: string[][] = [];
    for (let index = 0; index < notificationIds.length; index += 100)
      chunks.push(notificationIds.slice(index, index + 100));
    // Without its notice an item still shows, as the server worded it (the block's fallback), so a failed read
    // never keeps the inbox from loading; the next refresh asks again.
    const pages = await Promise.all(
      chunks.map((ids) =>
        api
          .request<{ data: InboxNotice[] }>({
            path: 'inbox/notices',
            query: { ids: ids.join(',') },
            signal,
          })
          .catch((error: unknown) => {
            if (signal?.aborted) throw error;
            return { data: [] as InboxNotice[] };
          }),
      ),
    );
    return pages.flatMap(({ data }) => data);
  },
};
