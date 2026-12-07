import type { LocaleResource } from '@nocobase/i18n';

const enUS = {
  messaging: {
    thread: 'Threads',
  },
  connection: {
    title: 'Slack',
    account: 'Bot',
    description:
      'A Slack app in Socket Mode: people mention the bot in a channel and talk in the thread of their message.',
  },
  capabilities: {
    messaging:
      'Receive messages that mention the bot, and reply in their thread.',
  },
  setup: {
    create: 'Create an app from a manifest, pasting this one:',
    apps: 'Slack apps',
    appToken:
      'Under Basic Information, generate an app-level token with the connections:write scope (it starts with xapp-).',
    install:
      'Install the app to your workspace and copy the Bot User OAuth Token (it starts with xoxb-).',
    save: 'Enter both tokens here and save; saving checks them with Slack.',
    invite: 'Invite the bot to each channel it should work in.',
  },
  form: {
    botToken: 'Bot token',
    botTokenHint:
      'The Bot User OAuth Token, xoxb-. Kept sealed; it is never shown again.',
    appToken: 'App-level token',
    appTokenHint:
      'With connections:write, xapp-. Kept sealed; it is never shown again.',
    channels: 'Channels',
    channelsNone:
      'Not in any channel yet. Invite the bot by typing /invite and its name in a channel, then save or test the connection.',
    channelsHint:
      'Updated when the connection is saved or tested. Invite the bot to a channel by typing /invite and its name there.',
  },
};

/**
 * English is the source of truth for this plugin's locale shape.
 */
export type SlackResource = LocaleResource<typeof enUS>;

export default enUS;
