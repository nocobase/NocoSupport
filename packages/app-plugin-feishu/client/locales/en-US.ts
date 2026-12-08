import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  connection: {
    title: 'Lark / Feishu',
    account: 'Bot',
    description:
      'A Feishu or Lark app’s bot: people mention it in a group, or open a topic in a topic group, and talk in the thread.',
    groups_one: '{{count}} group',
    groups_other: '{{count}} groups',
  },
  capabilities: {
    messaging:
      'Receive group messages that mention the bot, and reply in their thread.',
    notifications: 'Post notification cards in the groups the bot is in.',
  },
  setup: {
    create:
      'Create a custom app in the developer console and add the bot capability:',
    console: 'developer console',
    permissions:
      'Under Permissions, add im:message.group_at_msg:readonly, im:message:send_as_bot, im:chat:readonly, im:message.group_msg, im:resource and im:message:readonly.',
    credentials:
      'On Credentials & Basic Info, copy the App ID and the App Secret.',
    events:
      'Under Events & Callbacks, receive events through a long connection and add im.message.receive_v1, im.chat.member.bot.added_v1, im.chat.member.bot.deleted_v1, im.chat.disbanded_v1 and im.chat.updated_v1; then publish a version.',
    save: 'Enter the App ID and App Secret here and save; saving checks them with Feishu.',
  },
  form: {
    domain: 'Edition',
    domains: {
      feishu: 'Feishu',
      lark: 'Lark (international)',
    },
    appId: 'App ID',
    appSecret: 'App Secret',
    appSecretHint: 'Kept sealed; it is never shown again.',
    longConnectionHint:
      'Events arrive over a long connection this server opens, so no public address is needed.',
    groups: 'Groups',
    groupsNone:
      'Not in any group yet. Add the bot in a group’s settings under Bots, then save or test the connection.',
    groupsHint:
      'Updated when the connection is saved or tested. Add the bot to a group in the group’s settings under Bots.',
  },
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type FeishuResource = LocaleResource<typeof enUS>;

export default enUS;
