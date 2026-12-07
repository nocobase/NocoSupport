/** The plugin's translation namespace and the platform ids its server registers. */
export const DISCORD_NS = '@nocobase/app-plugin-discord';
export const DISCORD_PLATFORM = 'discord';
export const DISCORD_WEBHOOK_PLATFORM = 'discord-webhook';

/**
 * What the bot needs in a channel for chat: View Channel, Send Messages, Create Public Threads, Send Messages in
 * Threads, Read Message History and Attach Files, as one permissions number. The server's `inviteUrl` builds the same
 * link.
 */
const CHAT_PERMISSIONS = 309237746688n;
/** What the bot needs in a channel to post a notification: View Channel, Send Messages and Embed Links. */
const NOTIFY_PERMISSIONS = 19456n;

/**
 * The link that adds the bot to a server with what the switched-on capabilities need: chat (`messaging`),
 * notifications (`notifications`), or both. Chat's permissions when neither is given.
 */
export function inviteUrl(
  applicationId: string,
  capabilities: readonly string[] = ['messaging'],
): string {
  let permissions = 0n;
  if (capabilities.includes('messaging')) permissions |= CHAT_PERMISSIONS;
  if (capabilities.includes('notifications')) permissions |= NOTIFY_PERMISSIONS;
  const query = new URLSearchParams({
    client_id: applicationId,
    scope: 'bot',
    permissions: (permissions || CHAT_PERMISSIONS).toString(),
  });
  return `https://discord.com/oauth2/authorize?${query.toString()}`;
}

export const DEVELOPER_PORTAL = 'https://discord.com/developers/applications';

/** A server's icon on Discord's CDN, small enough for a tag. */
export const serverIconUrl = (serverId: string, icon: string): string =>
  `https://cdn.discordapp.com/icons/${encodeURIComponent(serverId)}/${encodeURIComponent(icon)}.png?size=64`;

/** What stands for a server without an icon: the first letters of its name's first two words, as fits a small tag. */
export const serverAcronym = (name: string): string =>
  name
    .split(/\s+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('');
