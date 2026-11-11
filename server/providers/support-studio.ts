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
  STUDIO_SECRET_PURPOSE,
  SupportStudioService,
} from './support-studio/service.js';

export const supportStudioToken =
  createServiceToken<SupportStudioService>('app/support-studio');

const RECONCILE_EVERY_MS = 60_000;

/** Tasks that are NocoBase Studio issues: a short schedule reads them again, as Studio sends no webhooks. */
export default class SupportStudioProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-studio';
  private schedule?: ScheduleExecutor;

  override register(): void {
    this.app.container.singleton(
      supportStudioToken,
      () =>
        new SupportStudioService(
          this.app.container.resolve(databaseManagerToken),
          this.app.container.resolve(secretsServiceToken),
          () => this.app.container.resolve(lifecycleRuntimeToken),
          this.app.container.resolve(loggingToken).getLogger('support-studio'),
        ),
    );
  }

  override boot(): Promise<void> {
    // So `secrets rotate` reseals the credential (and the unused webhook secret every connection row has) with the rest.
    const database = this.app.container.resolve(databaseManagerToken);
    this.app.container.resolve(secretsServiceToken).registerStore(
      createSecretsTableStore({
        name: 'support-studio',
        table: 'supportStudioApps',
        columns: ['token', 'webhookSecret'].map((column) => ({
          column,
          purpose: STUDIO_SECRET_PURPOSE,
          aad: (row: Record<string, unknown>) => [String(row.id)],
        })),
        connection: () => database.connection(),
      }),
    );
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const service = this.app.container.resolve(supportStudioToken);
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app.support-studio');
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
