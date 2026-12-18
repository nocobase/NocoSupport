import {
  connectionPlatformsToken,
  connectionsToken,
  hasCapability,
} from '@nocobase/app-plugin-connections/server';
import {
  MESSAGING_CAPABILITY,
  messagingToken,
} from '@nocobase/app-plugin-messaging/server';
import { jobExecutorServiceToken } from '@nocobase/app-server/jobs';
import { loggingToken } from '@nocobase/app-server/logging';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import { databaseManagerToken } from '@nocobase/db';
import {
  createServiceToken,
  ServiceProvider,
  type ServiceToken,
} from '@nocobase/service-provider';

import { WHATSAPP_PLATFORM } from '../channel.js';
import type { WhatsappConfig } from '../config.js';
import { DefaultWhatsappService } from '../services/whatsapp.js';
import { whatsappToken } from '../tokens.js';

/** The implementation behind `whatsappToken`, with what only this plugin's provider uses. */
export const whatsappInternalToken: ServiceToken<DefaultWhatsappService> =
  createServiceToken<DefaultWhatsappService>(
    '@nocobase/app-plugin-whatsapp/internal',
  );

export class WhatsappProvider extends ServiceProvider<AppPluginApplication> {
  public readonly name: string = '@nocobase/app-plugin-whatsapp';
  private schedule: { shutdown(): Promise<void> } | undefined;
  private unsubscribe: (() => void) | undefined;

  public override register(): void {
    const { container, config } = this.app;
    container.singleton(whatsappInternalToken, (resolver) => {
      const settings = config.get<WhatsappConfig>('whatsapp') ?? {};
      return new DefaultWhatsappService({
        database: resolver.resolve(databaseManagerToken),
        connections: () => resolver.resolve(connectionsToken),
        messaging: () => resolver.resolve(messagingToken),
        logger: resolver.resolve(loggingToken).getLogger('whatsapp'),
        options: settings.graphBase ? { graphBase: settings.graphBase } : {},
      });
    });
    container.singleton(whatsappToken, (resolver) =>
      resolver.resolve(whatsappInternalToken),
    );
  }

  public override boot(): Promise<void> {
    this.app.container
      .resolve(connectionPlatformsToken)
      .register(this.app.container.resolve(whatsappInternalToken).platform());
    return Promise.resolve();
  }

  public override async start(): Promise<void> {
    const { container, config } = this.app;
    const service = container.resolve(whatsappInternalToken);
    const connections = container.resolve(connectionsToken);
    // Every WhatsApp connection's channel is added, so what waits in a disabled one is kept and sent once it is on.
    for (const connection of await connections.list(WHATSAPP_PLATFORM))
      service.channel(connection.id);

    this.unsubscribe = connections.onChange((change) => {
      if (change.platform !== WHATSAPP_PLATFORM) return;
      if (change.type === 'created') service.channel(change.id);
      if (change.type === 'deleted') {
        service.removeChannel(change.id);
        // A connection's templates go with it.
        void service.forget(change.id).catch((error: unknown) => {
          this.app.container
            .resolve(loggingToken)
            .getLogger('whatsapp')
            .warn(
              { connectionId: change.id, error: String(error) },
              'The templates of a deleted connection could not be removed.',
            );
        });
      }
    });
    const minutes =
      config.get<WhatsappConfig>('whatsapp')?.templateSyncMinutes ?? 60;
    if (!minutes) return;
    const schedule = container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('@nocobase/app-plugin-whatsapp');
    await schedule.addJob({
      name: 'syncTemplates',
      options: { every: minutes * 60_000 },
      payload: {},
      // Each copy is a run of its connection: a failure shows on it and backs off, and the next copy tries again.
      execute: async () => {
        // Templates are for sending, so a connection with chat switched off is not copied.
        for (const connection of await connections.list(WHATSAPP_PLATFORM))
          if (hasCapability(connection, MESSAGING_CAPABILITY))
            await service.syncTemplates(connection.id);
      },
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
