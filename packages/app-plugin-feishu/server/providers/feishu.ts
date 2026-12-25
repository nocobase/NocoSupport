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

import { FEISHU_PLATFORM } from '../channel.js';
import type { FeishuConfig } from '../config.js';
import { FEISHU_NS } from '../constants.js';
import { feishuInternalToken } from '../internal.js';
import { FeishuNotificationChannel } from '../notifications.js';
import { DefaultFeishuService } from '../services/feishu.js';
import { feishuToken } from '../tokens.js';

export { feishuInternalToken } from '../internal.js';

export class FeishuProvider extends ServiceProvider<AppPluginApplication> {
  public readonly name: string = '@nocobase/app-plugin-feishu';
  private unsubscribe: (() => void) | undefined;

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
    const { container } = this.app;
    container
      .resolve(connectionPlatformsToken)
      .register(container.resolve(feishuInternalToken).platform());
    // The notification channel type, for an application that configures a `feishu` channel. An application without
    // the notification plugin still has its connections.
    if (container.has(notificationExtensionRegistryToken))
      container
        .resolve(notificationExtensionRegistryToken)
        .registerChannelType(FeishuNotificationChannel);
    return Promise.resolve();
  }

  public override async start(): Promise<void> {
    // Every Feishu connection's channel is added, so what waits in a disabled one is kept and sent once it is on.
    const service = this.app.container.resolve(feishuInternalToken);
    const connections = this.app.container.resolve(connectionsToken);
    for (const connection of await connections.list(FEISHU_PLATFORM))
      service.channel(connection.id);
    this.unsubscribe = connections.onChange((change) => {
      if (change.platform === FEISHU_PLATFORM && change.type === 'deleted')
        service.removeChannel(change.id);
    });
  }

  public override shutdown(): Promise<void> {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.app.container.resolveIfCreated(feishuInternalToken)?.disconnectAll();
    return Promise.resolve();
  }
}
