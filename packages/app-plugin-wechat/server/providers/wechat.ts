import {
  connectionPlatformsToken,
  connectionsToken,
} from '@nocobase/app-plugin-connections/server';
import { messagingToken } from '@nocobase/app-plugin-messaging/server';
import { i18nToken } from '@nocobase/app-server/i18n';
import { jobExecutorServiceToken } from '@nocobase/app-server/jobs';
import { loggingToken } from '@nocobase/app-server/logging';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import { databaseManagerToken } from '@nocobase/db';
import {
  createServiceToken,
  ServiceProvider,
  type ServiceToken,
} from '@nocobase/service-provider';

import { WECHAT_PLATFORM } from '../channel.js';
import type { WechatConfig } from '../config.js';
import { WECHAT_NS } from '../constants.js';
import { DefaultWechatService } from '../services/wechat.js';
import { wechatToken } from '../tokens.js';

/** WeCom says not to rely on its callbacks, and limits fetching without one strictly. */
const FETCH_EVERY_MS = 10 * 60_000;

/** The implementation behind `wechatToken`, with what only this plugin's provider uses. */
export const wechatInternalToken: ServiceToken<DefaultWechatService> =
  createServiceToken<DefaultWechatService>(
    '@nocobase/app-plugin-wechat/internal',
  );

export class WechatProvider extends ServiceProvider<AppPluginApplication> {
  public readonly name: string = '@nocobase/app-plugin-wechat';
  private schedule: { shutdown(): Promise<void> } | undefined;

  private unsubscribe: (() => void) | undefined;

  public override register(): void {
    const { container, config } = this.app;
    container.singleton(wechatInternalToken, (resolver) => {
      const settings = config.get<WechatConfig>('wechat') ?? {};
      return new DefaultWechatService({
        database: resolver.resolve(databaseManagerToken),
        connections: () => resolver.resolve(connectionsToken),
        messaging: () => resolver.resolve(messagingToken),
        logger: resolver.resolve(loggingToken).getLogger('wechat'),
        options: settings.apiBase ? { apiBase: settings.apiBase } : {},
        nonTextNote: async (locale, type) => {
          const i18n = resolver.resolve(i18nToken);
          await i18n.ensureLocaleLoaded(locale);
          return i18n.getFixedT(WECHAT_NS, locale)('message.nonText', {
            type,
          });
        },
      });
    });
    container.singleton(wechatToken, (resolver) =>
      resolver.resolve(wechatInternalToken),
    );
  }

  public override boot(): Promise<void> {
    this.app.container
      .resolve(connectionPlatformsToken)
      .register(this.app.container.resolve(wechatInternalToken).platform());
    return Promise.resolve();
  }

  public override async start(): Promise<void> {
    // Every WeCom connection's channel is added, so what waits in a disabled one is kept and sent once it is on.
    const service = this.app.container.resolve(wechatInternalToken);
    const connections = this.app.container.resolve(connectionsToken);
    for (const connection of await connections.list(WECHAT_PLATFORM))
      service.channel(connection.id);
    this.unsubscribe = connections.onChange((change) => {
      if (change.platform !== WECHAT_PLATFORM) return;
      if (change.type === 'created') service.channel(change.id);
      if (change.type === 'deleted') {
        service.removeChannel(change.id);
        void service.forget(change.id).catch((error: unknown) => {
          this.app.container
            .resolve(loggingToken)
            .getLogger('wechat')
            .warn(
              { connectionId: change.id, error: String(error) },
              'The cursors of a deleted connection could not be removed.',
            );
        });
      }
    });
    if ((this.app.config.get<WechatConfig>('wechat') ?? {}).schedule === false)
      return;
    const schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor(WECHAT_NS);
    await schedule.addJob({
      name: 'fetch',
      options: { every: FETCH_EVERY_MS },
      payload: {},
      execute: () => service.syncAll(),
    });
    await schedule.setup();
    this.schedule = schedule;
  }

  public override async shutdown(): Promise<void> {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    await this.schedule?.shutdown();
    this.schedule = undefined;
  }
}
