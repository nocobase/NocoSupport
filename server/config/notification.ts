import { defineMailChannelsConfig } from '@nocobase/app-plugin-notification-providers/config';
import { type AppConfigFactory } from '@nocobase/app-server/config';
import type { NotificationConfig } from '@nocobase/app-plugin-notification/server';

const notification: AppConfigFactory<NotificationConfig> =
  defineMailChannelsConfig({
    // The inbox reads the `inbox` in-app channel (server/support/inbox.ts): configured here, so every deployment
    // has it whatever config.yml says.
    defaults: {
      channels: { inbox: { type: 'in-app', provider: 'in-app' } },
    },
  });

export default notification;
