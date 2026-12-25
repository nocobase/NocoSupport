import {
  connectionPlatformsToken,
  connectionsToken,
} from '@nocobase/app-plugin-connections/server';
import { messagingToken } from '@nocobase/app-plugin-messaging/server';
import { i18nToken } from '@nocobase/app-server/i18n';
import { loggingToken } from '@nocobase/app-server/logging';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import { databaseManagerToken } from '@nocobase/db';
import { notificationExtensionRegistryToken } from '@nocobase/app-plugin-notification';
import { ServiceProvider } from '@nocobase/service-provider';

import { SLACK_PLATFORM } from '../channel.js';
import type { SlackConfig } from '../config.js';
import { SLACK_NS } from '../constants.js';
import { slackInternalToken } from '../internal.js';
import { SlackNotificationChannel } from '../notifications.js';
import { DefaultSlackService } from '../services/slack.js';
import { slackToken } from '../tokens.js';

export { slackInternalToken } from '../internal.js';

export class SlackProvider extends ServiceProvider<AppPluginApplication> {
  public readonly name: string = '@nocobase/app-plugin-slack';
  private unsubscribe: (() => void) | undefined;

  public override register(): void {
    const { container, config } = this.app;
    container.singleton(slackInternalToken, (resolver) => {
      const settings = config.get<SlackConfig>('slack') ?? {};
      return new DefaultSlackService({
        database: resolver.resolve(databaseManagerToken),
        connections: () => resolver.resolve(connectionsToken),
        messaging: () => resolver.resolve(messagingToken),
        logger: resolver.resolve(loggingToken).getLogger('slack'),
        options: {
          socketMode: settings.socketMode ?? true,
          ...(settings.apiUrl ? { apiUrl: settings.apiUrl } : {}),
        },
        attachmentNote: async (locale) => {
          const i18n = resolver.resolve(i18nToken);
          await i18n.ensureLocaleLoaded(locale);
          return i18n.getFixedT(SLACK_NS, locale)('message.attachment');
        },
      });
    });
    container.singleton(slackToken, (resolver) =>
      resolver.resolve(slackInternalToken),
    );
  }

  public override boot(): Promise<void> {
    const { container } = this.app;
    container
      .resolve(connectionPlatformsToken)
      .register(container.resolve(slackInternalToken).platform());
    // The notification channel type, for an application that configures a `slack` channel. An application without
    // the notification plugin still has its connections.
    if (container.has(notificationExtensionRegistryToken))
      container
        .resolve(notificationExtensionRegistryToken)
        .registerChannelType(SlackNotificationChannel);
    return Promise.resolve();
  }

  public override async start(): Promise<void> {
    // Every Slack connection's channel is added, so what waits in a disabled one is kept and sent once it is on.
    const service = this.app.container.resolve(slackInternalToken);
    const connections = this.app.container.resolve(connectionsToken);
    for (const connection of await connections.list(SLACK_PLATFORM))
      service.channel(connection.id);
    this.unsubscribe = connections.onChange((change) => {
      if (change.platform === SLACK_PLATFORM && change.type === 'deleted')
        service.removeChannel(change.id);
    });
  }

  public override shutdown(): Promise<void> {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.app.container.resolveIfCreated(slackInternalToken)?.disconnectAll();
    return Promise.resolve();
  }
}
