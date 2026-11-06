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
  SupportWhatsappService,
  WHATSAPP_SECRET_PURPOSE,
} from './support-whatsapp/service.js';

export const supportWhatsappToken = createServiceToken<SupportWhatsappService>(
  'app/support-whatsapp',
);

const DRAIN_EVERY_MS = 5_000;
const PRUNE_EVERY_MS = 60 * 60_000;

/** The WhatsApp channel: Meta calls in through a webhook, and a short schedule drains what arrived and what is owed. */
export default class SupportWhatsappProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-whatsapp';
  private schedule?: ScheduleExecutor;

  override register(): void {
    this.app.container.singleton(
      supportWhatsappToken,
      () =>
        new SupportWhatsappService(
          this.app.container.resolve(databaseManagerToken),
          this.app.container.resolve(secretsServiceToken),
          () => this.app.container.resolve(lifecycleRuntimeToken),
          this.app.container.resolve(serverFileRepositoryManagerToken),
          {
            graphBase: this.app.config.get<string>('supportWhatsapp.graphBase'),
          },
          this.app.container
            .resolve(loggingToken)
            .getLogger('support-whatsapp'),
        ),
    );
  }

  override boot(): Promise<void> {
    // So `secrets rotate` reseals these along with everything else.
    const database = this.app.container.resolve(databaseManagerToken);
    this.app.container.resolve(secretsServiceToken).registerStore(
      createSecretsTableStore({
        name: 'support-whatsapp',
        table: 'supportWhatsappApps',
        columns: ['accessToken', 'appSecret', 'verifyToken'].map((column) => ({
          column,
          purpose: WHATSAPP_SECRET_PURPOSE,
          aad: (row: Record<string, unknown>) => [String(row.id)],
        })),
        connection: () => database.connection(),
      }),
    );
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const service = this.app.container.resolve(supportWhatsappToken);
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app.support-whatsapp');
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
      execute: async () => {
        await service.prune();
        await service.syncTemplatesQuietly();
      },
    });
    await this.schedule.setup();
  }

  override async shutdown(): Promise<void> {
    await this.schedule?.shutdown();
    await this.app.container.resolve(supportWhatsappToken).drain();
  }
}
