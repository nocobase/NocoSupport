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
  GITHUB_SECRET_PURPOSE,
  SupportGithubService,
} from './support-github/service.js';

export const supportGithubToken =
  createServiceToken<SupportGithubService>('app/support-github');

const RECONCILE_EVERY_MS = 60_000;

/** Tasks that are GitHub issues: a short schedule reads them again, whatever the webhook brought. */
export default class SupportGithubProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-github';
  private schedule?: ScheduleExecutor;

  override register(): void {
    this.app.container.singleton(
      supportGithubToken,
      () =>
        new SupportGithubService(
          this.app.container.resolve(databaseManagerToken),
          this.app.container.resolve(secretsServiceToken),
          () => this.app.container.resolve(lifecycleRuntimeToken),
          {
            apiUrl: this.app.config.get<string>('supportGithub.apiUrl'),
            webUrl: this.app.config.get<string>('supportGithub.webUrl'),
          },
          this.app.container.resolve(loggingToken).getLogger('support-github'),
        ),
    );
  }

  override boot(): Promise<void> {
    // So `secrets rotate` reseals the token and the webhook's secret along with everything else.
    const database = this.app.container.resolve(databaseManagerToken);
    this.app.container.resolve(secretsServiceToken).registerStore(
      createSecretsTableStore({
        name: 'support-github',
        table: 'supportGithubApps',
        columns: ['token', 'webhookSecret'].map((column) => ({
          column,
          purpose: GITHUB_SECRET_PURPOSE,
          aad: (row: Record<string, unknown>) => [String(row.id)],
        })),
        connection: () => database.connection(),
      }),
    );
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const service = this.app.container.resolve(supportGithubToken);
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app.support-github');
    await this.schedule.addJob({
      name: 'reconcile',
      options: { every: RECONCILE_EVERY_MS },
      payload: {},
      execute: () => service.reconcile(),
    });
    await this.schedule.setup();
  }

  override async shutdown(): Promise<void> {
    await this.schedule?.shutdown();
  }
}
