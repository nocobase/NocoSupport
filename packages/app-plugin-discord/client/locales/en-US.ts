import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  connection: {
    title: 'Discord',
    description:
      'A Discord bot: customers mention it in a channel and talk in the thread it opens.',
  },
  setup: {
    create: 'Create an application in the Discord developer portal:',
    portal: 'Discord developer portal',
    token: 'On its Bot page, choose Reset Token and copy the bot token.',
    intent:
      'On the same page, turn on Message Content Intent under Privileged Gateway Intents, or the bot reads no words.',
    save: 'Enter the token here and save; Test checks it with Discord.',
    invite:
      'Once saved and tested, open the invite link below to add the bot to a server.',
  },
  form: {
    botToken: 'Bot token',
    botTokenHint: 'Kept sealed; it is never shown again.',
    staffRoles: 'Roles your colleagues hold',
    staffRolesHint:
      'Role IDs, separated by commas. Someone with one of these roles counts as one of your own people; left empty, everyone counts as the customer. To copy an ID, turn on Developer Mode in Discord and right-click the role.',
    staffRolesInvalid: 'A role ID is 17 to 20 digits',
    invite: 'Invite link',
    inviteHint:
      'Adds the bot to a server with the permissions it needs. The bot can be in any number of servers.',
  },
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type DiscordResource = LocaleResource<typeof enUS>;

export default enUS;
