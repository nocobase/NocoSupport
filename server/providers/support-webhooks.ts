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

import {
  SupportWebhookService,
  WEBHOOK_SECRET_PURPOSE,
} from './support-webhooks/service.js';

export const supportWebhooksToken = createServiceToken<SupportWebhookService>(
  'app/support-webhooks',
);

const DRAIN_EVERY_MS = 5_000;
const PRUNE_EVERY_MS = 60 * 60_000;

/** Sends the API channel's webhooks: a short schedule drains what changes to tickets wrote. */
export default class SupportWebhooksProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-webhooks';
  private schedule?: ScheduleExecutor;

  override register(): void {
    this.app.container.singleton(
      supportWebhooksToken,
      () =>
        new SupportWebhookService(
          this.app.container.resolve(databaseManagerToken),
          this.app.container.resolve(secretsServiceToken),
          this.app.config.get<boolean>('supportWebhooks.allowPrivateTargets') ??
            false,
          this.app.container
            .resolve(loggingToken)
            .getLogger('support-webhooks'),
        ),
    );
  }

  override boot(): Promise<void> {
    // So `secrets rotate` reseals webhook secrets along with everything else.
    const database = this.app.container.resolve(databaseManagerToken);
    this.app.container.resolve(secretsServiceToken).registerStore(
      createSecretsTableStore({
        name: 'support-webhooks',
        table: 'supportApiClients',
        columns: [
          {
            column: 'webhookSecret',
            purpose: WEBHOOK_SECRET_PURPOSE,
            aad: (row) => [String(row.id)],
          },
        ],
        connection: () => database.connection(),
      }),
    );
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const service = this.app.container.resolve(supportWebhooksToken);
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app.support-webhooks');
    await this.schedule.addJob({
      name: 'deliver',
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
    await this.schedule?.shutdown();
    await this.app.container.resolve(supportWebhooksToken).drain();
  }
}
