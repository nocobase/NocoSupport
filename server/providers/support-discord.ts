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
  DISCORD_SECRET_PURPOSE,
  SupportDiscordService,
} from './support-discord/service.js';

export const supportDiscordToken = createServiceToken<SupportDiscordService>(
  'app/support-discord',
);

const DRAIN_EVERY_MS = 5_000;
const PRUNE_EVERY_MS = 60 * 60_000;

/** The Discord channel: holds the Gateway connection, and drains what arrived and what is owed on a short schedule. */
export default class SupportDiscordProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-discord';
  private schedule?: ScheduleExecutor;

  override register(): void {
    this.app.container.singleton(
      supportDiscordToken,
      () =>
        new SupportDiscordService(
          this.app.container.resolve(databaseManagerToken),
          this.app.container.resolve(secretsServiceToken),
          () => this.app.container.resolve(lifecycleRuntimeToken),
          this.app.container.resolve(serverFileRepositoryManagerToken),
          {
            apiUrl: this.app.config.get<string>('supportDiscord.apiUrl'),
            gateway:
              this.app.config.get<boolean>('supportDiscord.gateway') ?? true,
          },
          this.app.container.resolve(loggingToken).getLogger('support-discord'),
        ),
    );
  }

  override boot(): Promise<void> {
    // So `secrets rotate` reseals the token along with everything else.
    const database = this.app.container.resolve(databaseManagerToken);
    this.app.container.resolve(secretsServiceToken).registerStore(
      createSecretsTableStore({
        name: 'support-discord',
        table: 'supportDiscordApps',
        columns: [
          ...['botToken'].map((column) => ({
            column,
            purpose: DISCORD_SECRET_PURPOSE,
            aad: (row: Record<string, unknown>) => [String(row.id)],
          })),
        ],
        connection: () => database.connection(),
      }),
    );
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const service = this.app.container.resolve(supportDiscordToken);
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app.support-discord');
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
    const service = this.app.container.resolve(supportDiscordToken);
    service.disconnect();
    await this.schedule?.shutdown();
    await service.drain();
  }
}
