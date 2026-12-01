/** The plugin's translation namespace and the platform id its server registers. */
export const SLACK_NS = '@nocobase/app-plugin-slack';
export const SLACK_PLATFORM = 'slack';

export const SLACK_APPS_PAGE = 'https://api.slack.com/apps';

/**
 * The Slack app as one manifest, pasted when it is created: Socket Mode, so no public address is needed, and the bot's
 * scopes and events. The history scopes and the message events let a customer reply in a ticket's thread without
 * mentioning the bot; the channel and user reads name the channel and who wrote; the file scopes keep a customer's files on
 * the ticket and send a reply's files into the thread. The channel events keep the list in
 * step: the bot removed, or the channel archived or deleted, takes it off; a rename renames it (`SLACK_CHANNEL_EVENTS`
 * in server/gateway.ts).
 */
export const SLACK_MANIFEST: string = JSON.stringify(
  {
    display_information: { name: 'NocoBase Support' },
    features: {
      bot_user: { display_name: 'NocoBase Support', always_online: true },
    },
    oauth_config: {
      scopes: {
        bot: [
          'app_mentions:read',
          'chat:write',
          'channels:read',
          'groups:read',
          'users:read',
          'channels:history',
          'groups:history',
          'files:read',
          'files:write',
        ],
      },
    },
    settings: {
      event_subscriptions: {
        bot_events: [
          'app_mention',
          'message.channels',
          'message.groups',
          'channel_left',
          'group_left',
          'channel_archive',
          'group_archive',
          'channel_deleted',
          'group_deleted',
          'channel_rename',
          'group_rename',
        ],
      },
      socket_mode_enabled: true,
      org_deploy_enabled: false,
      token_rotation_enabled: false,
    },
  },
  null,
  2,
);
