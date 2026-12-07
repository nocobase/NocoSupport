import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  messaging: {
    thread: 'Threads',
  },
  connection: {
    title: 'Discord',
    account: 'Bot',
    description:
      'A Discord bot: people mention it in a channel and talk in the thread it opens.',
  },
  setup: {
    create: 'Create an application in the Discord developer portal:',
    portal: 'Discord developer portal',
    token: 'On its Bot page, choose Reset Token and copy the bot token.',
    intent:
      'On the same page, turn on Message Content Intent under Privileged Gateway Intents, or the bot reads no words.',
    save: 'Enter the token here and save; saving checks it with Discord.',
    invite:
      'Once it passes, use the invite link below to add the bot to a server.',
    roleId:
      "For internal member roles, turn on Developer Mode in Discord's settings, then right-click a role to copy its ID.",
  },
  form: {
    botToken: 'Bot token',
    botTokenHint: 'Kept sealed; it is never shown again.',
    staffRoles: 'Internal member roles',
    staffRolesHint:
      'Role IDs, separated by commas. Someone with one of these roles counts as an internal member; left empty, everyone counts as outside.',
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
