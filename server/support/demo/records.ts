// The demo dataset's record of what it created (`supportDemoRecords`): each record by collection and id, written in
// the transaction that creates it.

import { randomUUID } from 'node:crypto';

import type { DatabaseConnection } from '@nocobase/db';

/** The demo accounts' addresses: `<username>@demo.example` for colleagues, `…@<company>.demo.example` for customers. */
export const DEMO_EMAIL_DOMAIN = 'demo.example';

/** The permission set of a support supervisor. */
export const SUPERVISOR_ROLE = 'support-supervisor';

export function isDemoEmail(email: string): boolean {
  const domain = email.toLowerCase().split('@')[1] ?? '';
  return (
    domain === DEMO_EMAIL_DOMAIN || domain.endsWith(`.${DEMO_EMAIL_DOMAIN}`)
  );
}

/**
 * What an import tracks. `user` is a demo account, disabled rather than deleted on removal; the rest are business
 * records, deleted with what hangs off them. A new business table the dataset writes to needs its place here and in
 * the removal (`clear.ts`); see `.agents/rules/demo-data.md`.
 */
export const DEMO_COLLECTIONS = [
  'user',
  // An administrator the import made a supervisor, who stops being one on removal; the account itself stays.
  'supervisorRole',
  'services',
  'tags',
  'companies',
  'contacts',
  'companyServices',
  'tickets',
  'supportMailboxes',
  'supportMailMessages',
  'supportMailThreads',
  'supportMailFollowers',
  'supportMailDeliveries',
  // What the web form brought in: the requests behind its tickets and those waiting or set aside.
  'supportFormRequests',
  'tasks',
  // The demo's GitHub connection, made only when there was none; removal leaves it if a real token replaced the demo's.
  'supportGithubApps',
  // The same for Linear, Jira and NocoBase Studio.
  'supportLinearApps',
  'supportJiraApps',
  'supportStudioApps',
  // The demo's Feishu connection, made only when there was none; removal leaves it if an app of one's own replaced it.
  'supportFeishuApps',
  'supportSlackApps',
  // The demo's Discord connection (a row of `connections`), made only when support's was not connected.
  'connections',
  // The demo's chat groups, with what was said in them and sent to them, found by their chat ids.
  'messagingChats',
  'approvals',
  // Knowledge articles: the plugin keeps them, so removal archives them rather than deleting.
  'knowledgeDocs',
  // External document sources the import added (one already there is used as it is): removal stops a sync and
  // removes them as the External documents page does.
  'supportKnowledgeSources',
  // A grouping run the story records: it belongs to no ticket, so it is found here, with the groups it wrote.
  'supportAgentRuns',
] as const;
export type DemoCollection = (typeof DEMO_COLLECTIONS)[number];

export async function track(
  connection: DatabaseConnection,
  collection: DemoCollection,
  ids: readonly string[],
): Promise<void> {
  const now = new Date();
  for (const recordId of ids) {
    const existing = await connection.query
      .selectFrom('supportDemoRecords')
      .select('id')
      .where('collection', '=', collection)
      .where('recordId', '=', recordId)
      .executeTakeFirst();
    if (existing) continue;
    await connection.query
      .insertInto('supportDemoRecords')
      .values({ id: randomUUID(), collection, recordId, createdAt: now })
      .execute();
  }
}

/** The tracked ids of each collection. */
export async function trackedIds(
  connection: DatabaseConnection,
): Promise<Record<DemoCollection, string[]>> {
  const rows = await connection.query
    .selectFrom('supportDemoRecords')
    .select(['collection', 'recordId'])
    .execute();
  const ids = Object.fromEntries(
    DEMO_COLLECTIONS.map((collection) => [collection, [] as string[]]),
  ) as Record<DemoCollection, string[]>;
  for (const row of rows) {
    const list = ids[row.collection as DemoCollection];
    if (list) list.push(String(row.recordId));
  }
  return ids;
}

/** Splits ids into chunks small enough for one `in` list. */
export function chunks<T>(values: readonly T[], size = 400): T[][] {
  const result: T[][] = [];
  for (let at = 0; at < values.length; at += size)
    result.push(values.slice(at, at + size));
  return result;
}
