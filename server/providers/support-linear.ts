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
  LINEAR_SECRET_PURPOSE,
  SupportLinearService,
} from './support-linear/service.js';

export const supportLinearToken =
  createServiceToken<SupportLinearService>('app/support-linear');

const RECONCILE_EVERY_MS = 60_000;

/** Tasks that are Linear issues: a short schedule reads them again, whatever the webhook brought. */
export default class SupportLinearProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-linear';
  private schedule?: ScheduleExecutor;

  override register(): void {
    this.app.container.singleton(
      supportLinearToken,
      () =>
        new SupportLinearService(
          this.app.container.resolve(databaseManagerToken),
          this.app.container.resolve(secretsServiceToken),
          () => this.app.container.resolve(lifecycleRuntimeToken),
          {
            apiUrl: this.app.config.get<string>('supportLinear.apiUrl'),
            webUrl: this.app.config.get<string>('supportLinear.webUrl'),
          },
          this.app.container.resolve(loggingToken).getLogger('support-linear'),
        ),
    );
  }

  override boot(): Promise<void> {
    // So `secrets rotate` reseals the token and the webhook's secret along with everything else.
    const database = this.app.container.resolve(databaseManagerToken);
    this.app.container.resolve(secretsServiceToken).registerStore(
      createSecretsTableStore({
        name: 'support-linear',
        table: 'supportLinearApps',
        columns: ['token', 'webhookSecret'].map((column) => ({
          column,
          purpose: LINEAR_SECRET_PURPOSE,
          aad: (row: Record<string, unknown>) => [String(row.id)],
        })),
        connection: () => database.connection(),
      }),
    );
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const service = this.app.container.resolve(supportLinearToken);
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app.support-linear');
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
