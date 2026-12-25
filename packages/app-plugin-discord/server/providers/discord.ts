import {
  connectionPlatformsToken,
  connectionsToken,
} from '@nocobase/app-plugin-connections/server';
import { messagingToken } from '@nocobase/app-plugin-messaging/server';
import { notificationExtensionRegistryToken } from '@nocobase/app-plugin-notification';
import { i18nToken } from '@nocobase/app-server/i18n';
import { loggingToken } from '@nocobase/app-server/logging';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';

import { DISCORD_PLATFORM } from '../channel.js';
import type { DiscordConfig } from '../config.js';
import { DISCORD_NS } from '../constants.js';
import { discordInternalToken } from '../internal.js';
import { DiscordNotificationChannel } from '../notifications.js';
import { DefaultDiscordService } from '../services/discord.js';
import { discordToken } from '../tokens.js';

export { discordInternalToken } from '../internal.js';

export class DiscordProvider extends ServiceProvider<AppPluginApplication> {
  public readonly name: string = '@nocobase/app-plugin-discord';
  private unsubscribe: (() => void) | undefined;

  public override register(): void {
    const { container, config } = this.app;
    container.singleton(discordInternalToken, (resolver) => {
      const settings = config.get<DiscordConfig>('discord') ?? {};
      return new DefaultDiscordService({
        database: resolver.resolve(databaseManagerToken),
        connections: () => resolver.resolve(connectionsToken),
        messaging: () => resolver.resolve(messagingToken),
        logger: resolver.resolve(loggingToken).getLogger('discord'),
        options: {
          gateway: settings.gateway ?? true,
          ...(settings.apiUrl ? { apiUrl: settings.apiUrl } : {}),
        },
        attachmentNote: async (locale) => {
          const i18n = resolver.resolve(i18nToken);
          await i18n.ensureLocaleLoaded(locale);
          return i18n.getFixedT(DISCORD_NS, locale)('message.attachment');
        },
      });
    });
    container.singleton(discordToken, (resolver) =>
      resolver.resolve(discordInternalToken),
    );
  }

  public override boot(): Promise<void> {
    const { container } = this.app;
    const service = container.resolve(discordInternalToken);
    const platforms = container.resolve(connectionPlatformsToken);
    platforms.register(service.platform());
    // The notification channel type, for an application that configures a `discord` channel. An application without
    // the notification plugin still has its connections.
    if (container.has(notificationExtensionRegistryToken))
      container
        .resolve(notificationExtensionRegistryToken)
        .registerChannelType(DiscordNotificationChannel);
    return Promise.resolve();
  }

  public override async start(): Promise<void> {
    // Every Discord connection's channel is added, so what waits in a disabled one is kept and sent once it is on.
    const service = this.app.container.resolve(discordInternalToken);
    const connections = this.app.container.resolve(connectionsToken);
    for (const connection of await connections.list(DISCORD_PLATFORM))
      service.channel(connection.id);
    this.unsubscribe = connections.onChange((change) => {
      if (change.platform === DISCORD_PLATFORM && change.type === 'deleted')
        service.removeChannel(change.id);
    });
  }

  public override shutdown(): Promise<void> {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.app.container.resolveIfCreated(discordInternalToken)?.disconnectAll();
    return Promise.resolve();
  }
}
