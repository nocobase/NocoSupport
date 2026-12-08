import { defineMailChannelsConfig } from '@nocobase/app-plugin-notification-providers/config';
import { type AppConfigFactory } from '@nocobase/app-server/config';
import type { NotificationConfig } from '@nocobase/app-plugin-notification/server';

const notification: AppConfigFactory<NotificationConfig> =
  defineMailChannelsConfig({
    // The inbox reads the `inbox` in-app channel (server/support/inbox.ts), and the channel notification rules post
    // through the `discord`, `feishu` and `slack` channels (server/support/channel-notifications.ts), whose types the
    // Discord, Feishu and Slack plugins register: configured here, so every deployment has them whatever config.yml says.
    defaults: {
      channels: {
        inbox: { type: 'in-app', provider: 'in-app' },
        discord: { type: 'discord', provider: 'discord' },
        feishu: { type: 'feishu', provider: 'feishu' },
        slack: { type: 'slack', provider: 'slack' },
      },
    },
  });

export default notification;
