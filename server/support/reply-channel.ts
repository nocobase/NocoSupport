// Whether a ticket's own channel is turned off, so a reply could not reach its customer. A reply is refused then
// (`writeTicketEntry`), and the ticket page greys out Reply saying why (`replyChannelOff` on the ticket detail).

import type { DatabaseConnection } from '@nocobase/db';

import { supportDiscordApp } from './discord-connection.js';
import { portalEnabled } from './settings.js';

type Row = Record<string, unknown>;

/** Each chat channel's app, one per channel: turned off, or never saved, it sends nothing. Discord's is a connection. */
const CHANNEL_APPS: Readonly<Record<string, string>> = {
  feishu: 'supportFeishuApps',
  slack: 'supportSlackApps',
  whatsapp: 'supportWhatsappApps',
  teams: 'supportTeamsApps',
  wechat: 'supportWechatApps',
};

/** The channels whose being turned off leaves a ticket without a way to answer. */
export type ReplyChannel =
  | 'feishu'
  | 'slack'
  | 'whatsapp'
  | 'discord'
  | 'teams'
  | 'wechat'
  | 'portal'
  | 'api';

/**
 * The ticket's channel, when it is turned off and nothing else reaches the customer: a chat channel's app turned off, the
 * portal turned off for a portal ticket, or no API client of its company left for an API ticket. A mail thread still
 * answers such a ticket, so then it is null. A mailbox turned off, and a group removed or a topic closed, are said
 * apart (`writeTicketEntry`).
 */
export async function replyChannelOff(
  connection: DatabaseConnection,
  row: Row,
): Promise<ReplyChannel | null> {
  const source = String(row.source);
  const ticketId = String(row.id);
  let off: boolean;
  const table = CHANNEL_APPS[source];
  if (source === 'discord') {
    off = !(await supportDiscordApp(connection))?.enabled;
  } else if (table) {
    const app = await connection.query
      .selectFrom(table)
      .select('enabled')
      .executeTakeFirst();
    off = !app?.enabled;
  } else if (source === 'portal') {
    off = !(await portalEnabled(connection));
  } else if (source === 'api') {
    // The company's systems read replies with a key of their own: once every one is revoked, none reads them.
    const client = await connection.query
      .selectFrom('supportApiClients')
      .select('id')
      .where('companyId', '=', String(row.companyId))
      .where('revokedAt', 'is', null)
      .executeTakeFirst();
    off = !client;
  } else return null;
  if (!off) return null;
  const thread = await connection.query
    .selectFrom('supportMailThreads')
    .select('id')
    .where('ticketId', '=', ticketId)
    .executeTakeFirst();
  return thread ? null : (source as ReplyChannel);
}
