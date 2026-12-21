import { defineMailChannelsConfig } from '@nocobase/app-plugin-notification-providers/config';
import { type AppConfigFactory } from '@nocobase/app-server/config';
import type { NotificationConfig } from '@nocobase/app-plugin-notification/server';

const notification: AppConfigFactory<NotificationConfig> =
  defineMailChannelsConfig({
    fields: {
      'channels.*.enabled': { type: 'boolean', default: true },
      'channels.*.mailer': { references: 'mailers' },
      'channels.*.host': { required: true },
      'channels.*.port': { type: 'number', required: true },
      'channels.*.secure': { type: 'boolean' },
      'channels.*.replyTo': { advanced: true },
      'channels.*.apiKey': { required: true },
      'channels.*.webhookUrl': { required: true },
      'channels.*.service': { required: true, enum: ['aliyun', 'tencent'] },
      'channels.*.signName': { required: true },
      'channels.*.templates.*.templateId': { required: true },
      'channels.*.aliyun.endpoint': { advanced: true },
      'channels.*.aliyun.regionId': { advanced: true },
      'channels.*.tencent.endpoint': { advanced: true },
      'channels.*.tencent.region': { advanced: true },
    },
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
