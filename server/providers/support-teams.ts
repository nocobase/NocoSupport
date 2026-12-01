import type { Application } from '@nocobase/app-server/application';
import { loggingToken } from '@nocobase/app-server/logging';
import {
  createSecretsTableStore,
  secretsServiceToken,
} from '@nocobase/app-server/secrets';
import { messagingToken } from '@nocobase/app-plugin-messaging/server';
import { databaseManagerToken } from '@nocobase/db';
import {
  createServiceToken,
  ServiceProvider,
} from '@nocobase/service-provider';

import {
  SupportTeamsService,
  TEAMS_SECRET_PURPOSE,
} from './support-teams/service.js';

export const supportTeamsToken =
  createServiceToken<SupportTeamsService>('app/support-teams');

/** The Teams channel: Microsoft calls in; the messaging engine handles and sends its messages. */
export default class SupportTeamsProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-teams';

  override register(): void {
    this.app.container.singleton(
      supportTeamsToken,
      () =>
        new SupportTeamsService(
          this.app.container.resolve(databaseManagerToken),
          this.app.container.resolve(secretsServiceToken),
          {
            loginUrl: this.app.config.get<string>('supportTeams.loginUrl'),
            keysUrl: this.app.config.get<string>('supportTeams.keysUrl'),
            graphUrl: this.app.config.get<string>('supportTeams.graphUrl'),
          },
          this.app.container.resolve(loggingToken).getLogger('support-teams'),
        ),
    );
  }

  override boot(): Promise<void> {
    // So `secrets rotate` reseals the secret along with everything else.
    const database = this.app.container.resolve(databaseManagerToken);
    this.app.container.resolve(secretsServiceToken).registerStore(
      createSecretsTableStore({
        name: 'support-teams',
        table: 'supportTeamsApps',
        columns: [
          {
            column: 'appSecret',
            purpose: TEAMS_SECRET_PURPOSE,
            aad: (row: Record<string, unknown>) => [String(row.id)],
          },
        ],
        connection: () => database.connection(),
      }),
    );
    // Its messages are stored, handled and sent by the messaging engine, which drains and prunes every channel.
    this.app.container
      .resolve(messagingToken)
      .addChannel(this.app.container.resolve(supportTeamsToken));
    return Promise.resolve();
  }
}
