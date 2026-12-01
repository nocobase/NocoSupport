// Which Discord connection is support's, and what support keeps about it that Discord does not: the service account its
// tickets are created by. The connection itself, its token, bot and staff roles, is a row of `connections`
// (`@nocobase/app-plugin-discord`). Support keeps one row here from the start, connected or not, so the id its Discord
// chats and threads are kept under never changes (`reconcile` in `server/providers/support-discord.ts`).

import type { DatabaseConnection } from '@nocobase/db';

import { IM_CONNECTION_ID } from '../providers/support-im/values.js';

export const SUPPORT_DISCORD_CONNECTIONS = 'supportDiscordConnections';
/** What `supportDiscordApps` sealed the bot token for, bound to its row id `default`, before connections were their own. */
export const LEGACY_DISCORD_PURPOSE = 'support.discord';
export const LEGACY_DISCORD_AAD: readonly string[] = ['default'];

type Row = Record<string, unknown>;

/** Support's own row for its Discord connection, if it has been made. */
export async function supportDiscordRow(
  connection: DatabaseConnection,
): Promise<Row | undefined> {
  return connection.query
    .selectFrom(SUPPORT_DISCORD_CONNECTIONS)
    .selectAll()
    .orderBy('createdAt', 'asc')
    .limit(1)
    .executeTakeFirst();
}

/** The connection a channel's chats and threads are kept under: Discord's is support's connection, the others `default`. */
export async function imConnectionId(
  connection: DatabaseConnection,
  provider: string,
): Promise<string> {
  if (provider !== 'discord') return IM_CONNECTION_ID;
  const row = await supportDiscordRow(connection);
  return row ? String(row.id) : IM_CONNECTION_ID;
}

/** The account a channel's tickets are created by: Discord's is kept by support, the others on their settings row. */
export async function imServiceUserId(
  connection: DatabaseConnection,
  channel: { readonly platform: string; readonly connectionId: string },
  app: Row,
): Promise<string> {
  if (channel.platform !== 'discord')
    return typeof app.serviceUserId === 'string' ? app.serviceUserId : '';
  const row = await connection.query
    .selectFrom(SUPPORT_DISCORD_CONNECTIONS)
    .select('serviceUserId')
    .where('id', '=', channel.connectionId)
    .executeTakeFirst();
  return typeof row?.serviceUserId === 'string' ? row.serviceUserId : '';
}

/**
 * Support's Discord connection as saved, when it is connected: whether it is on, the bot's id and name, and the account
 * its tickets are created by.
 */
export async function supportDiscordApp(
  connection: DatabaseConnection,
): Promise<
  | {
      id: string;
      enabled: boolean;
      botName: string | null;
      botUserId: string | null;
      serviceUserId: string | null;
    }
  | undefined
> {
  const row = await supportDiscordRow(connection);
  if (!row) return undefined;
  const saved = await connection.query
    .selectFrom('connections')
    .select(['enabled', 'name', 'identity'])
    .where('id', '=', String(row.id))
    .where('platform', '=', 'discord')
    .executeTakeFirst();
  if (!saved) return undefined;
  let identity: unknown = saved.identity;
  if (typeof identity === 'string')
    try {
      identity = JSON.parse(identity) as unknown;
    } catch {
      identity = null;
    }
  const { name, userId } =
    (identity as { name?: unknown; userId?: unknown } | null) ?? {};
  return {
    id: String(row.id),
    botUserId: typeof userId === 'string' && userId ? userId : null,
    serviceUserId:
      typeof row.serviceUserId === 'string' ? row.serviceUserId : null,
    enabled:
      saved.enabled === true || saved.enabled === 1 || saved.enabled === '1',
    botName:
      typeof name === 'string' && name
        ? name
        : typeof saved.name === 'string'
          ? saved.name
          : null,
  };
}
