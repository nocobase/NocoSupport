import type { Application } from '@nocobase/app-server/application';
import { jobExecutorServiceToken } from '@nocobase/app-server/jobs';
import { loggingToken } from '@nocobase/app-server/logging';
import {
  createSecretsTableStore,
  secretsServiceToken,
} from '@nocobase/app-server/secrets';
import { messagingToken } from '@nocobase/app-plugin-messaging/server';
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

const SYNC_TEMPLATES_EVERY_MS = 60 * 60_000;

/** The WhatsApp channel: Meta calls in through a webhook; the messaging engine handles and sends its messages, and its templates are copied hourly. */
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
    // Its messages are stored, handled and sent by the messaging engine, which drains and prunes every channel.
    this.app.container
      .resolve(messagingToken)
      .addChannel(this.app.container.resolve(supportWhatsappToken));
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const service = this.app.container.resolve(supportWhatsappToken);
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app.support-whatsapp');
    await this.schedule.addJob({
      name: 'syncTemplates',
      options: { every: SYNC_TEMPLATES_EVERY_MS },
      payload: {},
      execute: () => service.syncTemplatesQuietly(),
    });
    await this.schedule.setup();
  }

  override async shutdown(): Promise<void> {
    await this.schedule?.shutdown();
  }
}
