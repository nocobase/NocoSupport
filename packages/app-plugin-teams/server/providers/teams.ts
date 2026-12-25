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

import { TEAMS_PLATFORM } from '../channel.js';
import type { TeamsConfig } from '../config.js';
import { TEAMS_NS } from '../constants.js';
import { DefaultTeamsService } from '../services/teams.js';
import { teamsToken } from '../tokens.js';

/** The implementation behind `teamsToken`, with what only this plugin's provider uses. */
export const teamsInternalToken: ServiceToken<DefaultTeamsService> =
  createServiceToken<DefaultTeamsService>(
    '@nocobase/app-plugin-teams/internal',
  );

export class TeamsProvider extends ServiceProvider<AppPluginApplication> {
  public readonly name: string = '@nocobase/app-plugin-teams';

  private unsubscribe: (() => void) | undefined;

  public override register(): void {
    const { container, config } = this.app;
    container.singleton(teamsInternalToken, (resolver) => {
      const settings = config.get<TeamsConfig>('teams') ?? {};
      return new DefaultTeamsService({
        database: resolver.resolve(databaseManagerToken),
        connections: () => resolver.resolve(connectionsToken),
        messaging: () => resolver.resolve(messagingToken),
        logger: resolver.resolve(loggingToken).getLogger('teams'),
        endpoints: {
          ...(settings.loginUrl ? { loginUrl: settings.loginUrl } : {}),
          ...(settings.keysUrl ? { keysUrl: settings.keysUrl } : {}),
          ...(settings.graphUrl ? { graphUrl: settings.graphUrl } : {}),
        },
        attachmentNote: async (locale) => {
          const i18n = resolver.resolve(i18nToken);
          await i18n.ensureLocaleLoaded(locale);
          return i18n.getFixedT(TEAMS_NS, locale)('message.attachment');
        },
      });
    });
    container.singleton(teamsToken, (resolver) =>
      resolver.resolve(teamsInternalToken),
    );
  }

  public override boot(): Promise<void> {
    this.app.container
      .resolve(connectionPlatformsToken)
      .register(this.app.container.resolve(teamsInternalToken).platform());
    return Promise.resolve();
  }

  public override async start(): Promise<void> {
    // Every Teams connection's channel is added, so what waits in a disabled one is kept and sent once it is on.
    const service = this.app.container.resolve(teamsInternalToken);
    const connections = this.app.container.resolve(connectionsToken);
    for (const connection of await connections.list(TEAMS_PLATFORM))
      service.channel(connection.id);
    this.unsubscribe = connections.onChange((change) => {
      if (change.platform !== TEAMS_PLATFORM) return;
      if (change.type === 'created') service.channel(change.id);
      if (change.type === 'deleted') {
        service.removeChannel(change.id);
        void service.forget(change.id).catch((error: unknown) => {
          this.app.container
            .resolve(loggingToken)
            .getLogger('teams')
            .warn(
              { connectionId: change.id, error: String(error) },
              'The channels of a deleted connection could not be removed.',
            );
        });
      }
    });
  }

  public override shutdown(): Promise<void> {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    return Promise.resolve();
  }
}
