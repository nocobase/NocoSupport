import type { DatabaseConnection } from '@nocobase/db';

/** Integrations whose service account an app acts as: the account goes when the integration does, not before. */
export const SERVICE_ACCOUNT_TABLES = [
  'supportApiClients',
  'supportMailboxes',
  // Support's Feishu connection; its app lives in `connections`.
  'supportFeishuConnections',
  // Support's Slack connection; its app lives in `connections`.
  'supportSlackConnections',
  // Support's Discord connection; its bot lives in `connections`.
  'supportDiscordConnections',
  // Support's Teams connection; its bot lives in `connections`.
  'supportTeamsConnections',
  // Support's WeChat connection; its WeCom app lives in `connections`.
  'supportWechatConnections',
  // Support's WhatsApp connection; its number lives in `connections`.
  'supportWhatsappConnections',
] as const;

/** Whether a user is how a connected integration acts, rather than a colleague. */
export async function isServiceAccount(
  connection: DatabaseConnection,
  userId: string,
): Promise<boolean> {
  for (const table of SERVICE_ACCOUNT_TABLES)
    if (
      await connection.query
        .selectFrom(table)
        .select('id')
        .where('serviceUserId', '=', userId)
        .limit(1)
        .executeTakeFirst()
    )
      return true;
  return false;
}
