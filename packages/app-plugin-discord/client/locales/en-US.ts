import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  messaging: {
    thread: 'Threads',
  },
  connection: {
    title: 'Discord Bot',
    account: 'Bot',
    description:
      'A Discord bot: people mention it in a channel and talk in the thread it opens.',
    servers_one: '{{count}} server',
    servers_other: '{{count}} servers',
  },
  capabilities: {
    messaging:
      'Receive messages that mention the bot, and reply in their thread.',
    notifications: "Post notifications to the server's channels.",
  },
  webhook: {
    title: 'Discord Webhook',
    account: 'Webhook',
    description:
      "A Discord channel's webhook: notifications are posted in that channel.",
    url: 'Webhook URL',
    setup: {
      open: "In Discord, open the channel's Edit Channel › Integrations › Webhooks.",
      create: 'Choose New Webhook, then Copy Webhook URL.',
      save: 'Paste it here and save; saving checks it with Discord.',
    },
  },
  setup: {
    create: "In the Discord developer portal, create an application; on its Bot page, choose Reset Token and copy the token.",
    portal: "Discord developer portal",
    intent: "On the same page, turn on Message Content Intent, or the bot cannot read messages.",
    save: "Enter the token below and save; saving checks it with Discord.",
    invite: "Add the bot to a server with the invite link below.",
    notifications: "If the bot is already in the server, allow it to Send Messages and Embed Links in the channels it posts notifications in.",
  },
  form: {
    botToken: 'Bot token',
    botTokenHint: 'Kept sealed; it is never shown again.',
    staffRoles: 'Internal member roles',
    staffRolesHint: "Role IDs, separated by commas. Someone with one of these roles counts as an internal member; left empty, everyone counts as outside. To copy a role's ID, turn on Developer Mode in Discord's settings and right-click the role.",
    staffRolesInvalid: 'A role ID is 17 to 20 digits',
    servers: 'Servers',
    serversNone:
      'Not in any server yet. Add the bot with the invite link below.',
    serversHint:
      'Updated when the connection is saved or tested. Add the bot to a server with the invite link; the permissions it needs come pre-selected.',
    invite: 'Invite link',
    inviteHint:
      'Add the bot to a server with this link; the permissions it needs come pre-selected. The bot can be in any number of servers.',
  },
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type DiscordResource = LocaleResource<typeof enUS>;

export default enUS;
