/** The plugin's translation namespace and the platform id its server registers. */
export const DISCORD_NS = '@nocobase/app-plugin-discord';
export const DISCORD_PLATFORM = 'discord';

/**
 * What the bot needs in a channel: View Channel, Send Messages, Create Public Threads, Send Messages in Threads, Read
 * Message History and Attach Files, as one permissions number. The server's `inviteUrl` builds the same link.
 */
const BOT_PERMISSIONS = '309237746688';

/** The link that adds the bot to a server with what it needs. */
export function inviteUrl(applicationId: string): string {
  const query = new URLSearchParams({
    client_id: applicationId,
    scope: 'bot',
    permissions: BOT_PERMISSIONS,
  });
  return `https://discord.com/oauth2/authorize?${query.toString()}`;
}

export const DEVELOPER_PORTAL = 'https://discord.com/developers/applications';
