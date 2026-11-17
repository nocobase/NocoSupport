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
  SupportTeamsService,
  TEAMS_SECRET_PURPOSE,
} from './support-teams/service.js';

export const supportTeamsToken =
  createServiceToken<SupportTeamsService>('app/support-teams');

const DRAIN_EVERY_MS = 5_000;
const PRUNE_EVERY_MS = 60 * 60_000;

/** The Teams channel: Microsoft calls in, so this only drains what arrived and what is owed on a short schedule. */
export default class SupportTeamsProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-teams';
  private schedule?: ScheduleExecutor;

  override register(): void {
    this.app.container.singleton(
      supportTeamsToken,
      () =>
        new SupportTeamsService(
          this.app.container.resolve(databaseManagerToken),
          this.app.container.resolve(secretsServiceToken),
          () => this.app.container.resolve(lifecycleRuntimeToken),
          this.app.container.resolve(serverFileRepositoryManagerToken),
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
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const service = this.app.container.resolve(supportTeamsToken);
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app.support-teams');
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
  }

  override async shutdown(): Promise<void> {
    const service = this.app.container.resolve(supportTeamsToken);
    await this.schedule?.shutdown();
    await service.drain();
  }
}
