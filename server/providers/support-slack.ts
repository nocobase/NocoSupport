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
  SLACK_SECRET_PURPOSE,
  SupportSlackService,
} from './support-slack/service.js';

export const supportSlackToken =
  createServiceToken<SupportSlackService>('app/support-slack');

/** The Slack channel: holds the Socket Mode connection (the messaging engine handles and sends its messages). */
export default class SupportSlackProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-slack';

  override register(): void {
    this.app.container.singleton(
      supportSlackToken,
      () =>
        new SupportSlackService(
          this.app.container.resolve(databaseManagerToken),
          this.app.container.resolve(secretsServiceToken),
          {
            apiUrl: this.app.config.get<string>('supportSlack.apiUrl'),
            socketMode:
              this.app.config.get<boolean>('supportSlack.socketMode') ?? true,
          },
          this.app.container.resolve(loggingToken).getLogger('support-slack'),
        ),
    );
  }

  override boot(): Promise<void> {
    // So `secrets rotate` reseals the tokens along with everything else.
    const database = this.app.container.resolve(databaseManagerToken);
    this.app.container.resolve(secretsServiceToken).registerStore(
      createSecretsTableStore({
        name: 'support-slack',
        table: 'supportSlackApps',
        columns: [
          ...['botToken', 'appToken'].map((column) => ({
            column,
            purpose: SLACK_SECRET_PURPOSE,
            aad: (row: Record<string, unknown>) => [String(row.id)],
          })),
        ],
        connection: () => database.connection(),
      }),
    );
    // Its messages are stored, handled and sent by the messaging engine, which drains and prunes every channel.
    this.app.container
      .resolve(messagingToken)
      .addChannel(this.app.container.resolve(supportSlackToken));
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    await this.app.container.resolve(supportSlackToken).connect();
  }

  override shutdown(): Promise<void> {
    this.app.container.resolve(supportSlackToken).disconnect();
    return Promise.resolve();
  }
}
