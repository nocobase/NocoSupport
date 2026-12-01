// Which Discord connection is support's, and what support keeps about it that Discord does not: the service account its
// tickets are created by. The connection itself, its token, bot and staff roles, is a row of `connections`
// (`@nocobase/app-plugin-discord`). Support keeps one row here from the start, connected or not, so the id its Discord
// chats and threads are kept under never changes (`reconcile` in `server/support/channel-connection.ts`).

import type { DatabaseConnection } from '@nocobase/db';

import {
  SUPPORT_CHANNEL_CONNECTIONS,
  supportChannelApp,
  supportChannelRow,
} from './channel-connection.js';

export { imConnectionId, imServiceUserId } from './channel-connection.js';

export const SUPPORT_DISCORD_CONNECTIONS: string =
  SUPPORT_CHANNEL_CONNECTIONS.discord;

type Row = Record<string, unknown>;

/** Support's own row for its Discord connection, if it has been made. */
export function supportDiscordRow(
  connection: DatabaseConnection,
): Promise<Row | undefined> {
  return supportChannelRow(connection, 'discord');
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
  const app = await supportChannelApp(connection, 'discord');
  return app
    ? {
        id: app.id,
        enabled: app.enabled,
        botName: app.botName,
        botUserId: app.botUserId,
        serviceUserId: app.serviceUserId,
      }
    : undefined;
}
