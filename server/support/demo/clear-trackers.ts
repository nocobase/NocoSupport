import type { DatabaseConnection } from '@nocobase/db';

type Row = Record<string, unknown>;

const identityLogin = (value: unknown): string => {
  let identity: unknown = value;
  if (typeof identity === 'string') {
    try {
      identity = JSON.parse(identity) as unknown;
    } catch {
      identity = null;
    }
  }
  const login = (identity as Row | null)?.login;
  return typeof login === 'string' ? login : '';
};

/**
 * Removes the demo's connection on an issue tracker, as Disconnect does, when the import made it and it still says it is
 * the demo's account: its runs and deliveries with it, and what support kept about it (the default container, the
 * agents' repositories, the last delivery). Support's row stays, so its id serves the next connection.
 */
export async function removeDemoTracker(
  connection: DatabaseConnection,
  tracked: readonly string[],
  platform: string,
  table: string,
  login: string,
): Promise<void> {
  if (!tracked.length) return;
  const own = await connection.query
    .selectFrom(table)
    .select('id')
    .orderBy('createdAt', 'asc')
    .limit(1)
    .executeTakeFirst();
  const id = typeof own?.id === 'string' ? own.id : '';
  if (!id || !tracked.includes(id)) return;
  const saved = await connection.query
    .selectFrom('connections')
    .select(['identity'])
    .where('id', '=', id)
    .where('platform', '=', platform)
    .executeTakeFirst();
  if (!saved || identityLogin(saved.identity) !== login) return;
  for (const other of ['connectionRuns', 'connectionWebhookEvents'])
    await connection.query
      .deleteFrom(other)
      .where('connectionId', '=', id)
      .execute();
  await connection.query
    .deleteFrom('connections')
    .where('id', '=', id)
    .execute();
  const columns = {
    github: ['defaultRepo', 'agentRepos', 'lastWebhookAt'],
    linear: ['defaultRepo', 'lastWebhookAt'],
    jira: ['defaultRepo', 'lastWebhookAt'],
    studio: ['defaultRepo'],
  }[platform] ?? ['defaultRepo'];
  await connection.query
    .updateTable(table)
    .set({
      ...Object.fromEntries(columns.map((column) => [column, null])),
      updatedAt: new Date(),
    })
    .where('id', '=', id)
    .execute();
}
