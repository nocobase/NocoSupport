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
  JIRA_SECRET_PURPOSE,
  SupportJiraService,
} from './support-jira/service.js';

export const supportJiraToken =
  createServiceToken<SupportJiraService>('app/support-jira');

const RECONCILE_EVERY_MS = 60_000;

/** Tasks that are Jira issues: a short schedule reads them again, whatever the webhook brought. */
export default class SupportJiraProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-jira';
  private schedule?: ScheduleExecutor;

  override register(): void {
    this.app.container.singleton(
      supportJiraToken,
      () =>
        new SupportJiraService(
          this.app.container.resolve(databaseManagerToken),
          this.app.container.resolve(secretsServiceToken),
          () => this.app.container.resolve(lifecycleRuntimeToken),
          this.app.container.resolve(loggingToken).getLogger('support-jira'),
        ),
    );
  }

  override boot(): Promise<void> {
    // So `secrets rotate` reseals the credential and the webhook's secret along with everything else.
    const database = this.app.container.resolve(databaseManagerToken);
    this.app.container.resolve(secretsServiceToken).registerStore(
      createSecretsTableStore({
        name: 'support-jira',
        table: 'supportJiraApps',
        columns: ['token', 'webhookSecret'].map((column) => ({
          column,
          purpose: JIRA_SECRET_PURPOSE,
          aad: (row: Record<string, unknown>) => [String(row.id)],
        })),
        connection: () => database.connection(),
      }),
    );
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const service = this.app.container.resolve(supportJiraToken);
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app.support-jira');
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
