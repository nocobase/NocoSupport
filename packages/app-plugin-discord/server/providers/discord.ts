import {
  connectionPlatformsToken,
  connectionsToken,
} from '@nocobase/app-plugin-connections/server';
import { messagingToken } from '@nocobase/app-plugin-messaging/server';
import { i18nToken } from '@nocobase/app-server/i18n';
import { loggingToken } from '@nocobase/app-server/logging';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import { databaseManagerToken } from '@nocobase/db';
import {
  createServiceToken,
  ServiceProvider,
  type ServiceToken,
} from '@nocobase/service-provider';

import { DISCORD_PLATFORM } from '../channel.js';
import type { DiscordConfig } from '../config.js';
import { DISCORD_NS } from '../constants.js';
import { DefaultDiscordService } from '../services/discord.js';
import { discordToken } from '../tokens.js';

/** The implementation behind `discordToken`, with what only this plugin's provider uses. */
export const discordInternalToken: ServiceToken<DefaultDiscordService> =
  createServiceToken<DefaultDiscordService>(
    '@nocobase/app-plugin-discord/internal',
  );

export class DiscordProvider extends ServiceProvider<AppPluginApplication> {
  public readonly name: string = '@nocobase/app-plugin-discord';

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
    this.app.container
      .resolve(connectionPlatformsToken)
      .register(this.app.container.resolve(discordInternalToken).platform());
    return Promise.resolve();
  }

  public override async start(): Promise<void> {
    // Every Discord connection's channel is added, so what waits in a disabled one is kept and sent once it is on.
    const service = this.app.container.resolve(discordInternalToken);
    for (const connection of await this.app.container
      .resolve(connectionsToken)
      .list(DISCORD_PLATFORM))
      service.channel(connection.id);
  }

  public override shutdown(): Promise<void> {
    this.app.container.resolveIfCreated(discordInternalToken)?.disconnectAll();
    return Promise.resolve();
  }
}
