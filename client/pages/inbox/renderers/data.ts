import type {
  InboxData,
  InboxEntry,
  InboxJson,
} from '#extensions/nocobase-inbox/model';

// Readers for a support notice's `data` (server report): JSON the renderers word every type from, in the viewer's
// language. Every reader tolerates a missing or malformed value, so an item never fails to render.

/** The notification types the support feature sends (server `NOTIFICATION_TYPES`), in the preferences' order. */
export const NOTICE_TYPES = [
  'ticketAssigned',
  'taskAssigned',
  'taskMentioned',
  'ticketCustomerMessage',
  'ticketCustomerSilent',
  'ticketSlaWarning',
  'ticketSlaBreached',
  'taskDueSoon',
  'ticketTaskCompleted',
  'serviceExpiring',
  'approvalRequested',
  'approvalDecided',
  'approvalCommented',
  'ticketReplyUndelivered',
  'taskSyncFailed',
  'agentRunFailed',
  'agentHandoff',
  'customerSpike',
  'knowledgeSyncFailed',
  'channelGroupUnbound',
] as const;
export type NoticeType = (typeof NOTICE_TYPES)[number];

export const NOTICE_SOURCE = 'support';

type JsonObject = { readonly [key: string]: InboxJson };

function isObject(value: InboxJson | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The notice's data, or an empty object. */
export function dataOf(entry: InboxEntry): InboxData {
  return entry.notice?.data ?? {};
}

export function objectAt(
  data: JsonObject | undefined,
  key: string,
): JsonObject | undefined {
  const value = data?.[key];
  return isObject(value) ? value : undefined;
}

export function textAt(
  data: JsonObject | undefined,
  key: string,
): string | null {
  const value = data?.[key];
  return typeof value === 'string' && value !== '' ? value : null;
}

export function numberAt(
  data: JsonObject | undefined,
  key: string,
): number | null {
  const value = data?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** A `{ id, name }` the server sent, by its name, or null. */
export function nameAt(
  data: JsonObject | undefined,
  key: string,
): string | null {
  return textAt(objectAt(data, key), 'name');
}

/** The id of what the item is about: from `data[key].id`, else the notice's subject. */
export function subjectId(entry: InboxEntry, key: string): string | null {
  return (
    textAt(objectAt(dataOf(entry), key), 'id') ??
    entry.notice?.subject?.id ??
    null
  );
}

/** Where the item opens: its route, as the server set it. */
export function routeOf(entry: InboxEntry): string | null {
  const { target } = entry.item;
  return target?.type === 'route' ? target.path : null;
}
