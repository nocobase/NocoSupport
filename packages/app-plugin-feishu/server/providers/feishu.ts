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

import { FEISHU_PLATFORM } from '../channel.js';
import type { FeishuConfig } from '../config.js';
import { FEISHU_NS } from '../constants.js';
import { DefaultFeishuService } from '../services/feishu.js';
import { feishuToken } from '../tokens.js';

/** The implementation behind `feishuToken`, with what only this plugin's provider uses. */
export const feishuInternalToken: ServiceToken<DefaultFeishuService> =
  createServiceToken<DefaultFeishuService>(
    '@nocobase/app-plugin-feishu/internal',
  );

export class FeishuProvider extends ServiceProvider<AppPluginApplication> {
  public readonly name: string = '@nocobase/app-plugin-feishu';

  public override register(): void {
    const { container, config } = this.app;
    container.singleton(feishuInternalToken, (resolver) => {
      const settings = config.get<FeishuConfig>('feishu') ?? {};
      return new DefaultFeishuService({
        database: resolver.resolve(databaseManagerToken),
        connections: () => resolver.resolve(connectionsToken),
        messaging: () => resolver.resolve(messagingToken),
        logger: resolver.resolve(loggingToken).getLogger('feishu'),
        options: {
          longConnection: settings.longConnection ?? true,
          ...(settings.baseUrl ? { baseUrl: settings.baseUrl } : {}),
        },
        notes: async (locale) => {
          const i18n = resolver.resolve(i18nToken);
          await i18n.ensureLocaleLoaded(locale);
          const t = i18n.getFixedT(FEISHU_NS, locale);
          return {
            attachment: t('message.attachment'),
            nonText: (type) => t('message.nonText', { type }),
          };
        },
      });
    });
    container.singleton(feishuToken, (resolver) =>
      resolver.resolve(feishuInternalToken),
    );
  }

  public override boot(): Promise<void> {
    this.app.container
      .resolve(connectionPlatformsToken)
      .register(this.app.container.resolve(feishuInternalToken).platform());
    return Promise.resolve();
  }

  public override async start(): Promise<void> {
    // Every Feishu connection's channel is added, so what waits in a disabled one is kept and sent once it is on.
    const service = this.app.container.resolve(feishuInternalToken);
    for (const connection of await this.app.container
      .resolve(connectionsToken)
      .list(FEISHU_PLATFORM))
      service.channel(connection.id);
  }

  public override shutdown(): Promise<void> {
    this.app.container.resolveIfCreated(feishuInternalToken)?.disconnectAll();
    return Promise.resolve();
  }
}
