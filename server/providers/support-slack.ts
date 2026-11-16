import { serverFileRepositoryManagerToken } from '@nocobase/app-plugin-file/server';
import type { Application } from '@nocobase/app-server/application';
import { jobExecutorServiceToken } from '@nocobase/app-server/jobs';
import { loggingToken } from '@nocobase/app-server/logging';
import {
  createSecretsTableStore,
  secretsServiceToken,
} from '@nocobase/app-server/secrets';
import { databaseManagerToken } from '@nocobase/db';
import type { ScheduleExecutor } from '@nocobase/jobs';
import {
  createServiceToken,
  ServiceProvider,
} from '@nocobase/service-provider';

import { lifecycleRuntimeToken } from './lifecycles.js';
import {
  SLACK_SECRET_PURPOSE,
  SupportSlackService,
} from './support-slack/service.js';

export const supportSlackToken =
  createServiceToken<SupportSlackService>('app/support-slack');

const DRAIN_EVERY_MS = 5_000;
const PRUNE_EVERY_MS = 60 * 60_000;

/** The Slack channel: holds the Socket Mode connection, and drains what arrived and what is owed on a short schedule. */
export default class SupportSlackProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-slack';
  private schedule?: ScheduleExecutor;

  override register(): void {
    this.app.container.singleton(
      supportSlackToken,
      () =>
        new SupportSlackService(
          this.app.container.resolve(databaseManagerToken),
          this.app.container.resolve(secretsServiceToken),
          () => this.app.container.resolve(lifecycleRuntimeToken),
          this.app.container.resolve(serverFileRepositoryManagerToken),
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
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const service = this.app.container.resolve(supportSlackToken);
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app.support-slack');
    await this.schedule.addJob({
      name: 'drain',
      options: { every: DRAIN_EVERY_MS },
      payload: {},
      execute: () => service.drain(),
    });
    await this.schedule.addJob({
      name: 'prune',
      options: { every: PRUNE_EVERY_MS },
      payload: {},
      execute: () => service.prune(),
    });
    await this.schedule.setup();
    await service.connect();
  }

  override async shutdown(): Promise<void> {
    const service = this.app.container.resolve(supportSlackToken);
    service.disconnect();
    await this.schedule?.shutdown();
    await service.drain();
  }
}
