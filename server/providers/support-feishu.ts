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
  FEISHU_SECRET_PURPOSE,
  SupportFeishuService,
} from './support-feishu/service.js';

export const supportFeishuToken =
  createServiceToken<SupportFeishuService>('app/support-feishu');

const DRAIN_EVERY_MS = 5_000;
const PRUNE_EVERY_MS = 60 * 60_000;

/** The Feishu channel: holds the long connection, and drains what arrived and what is owed on a short schedule. */
export default class SupportFeishuProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-feishu';
  private schedule?: ScheduleExecutor;

  override register(): void {
    this.app.container.singleton(
      supportFeishuToken,
      () =>
        new SupportFeishuService(
          this.app.container.resolve(databaseManagerToken),
          this.app.container.resolve(secretsServiceToken),
          () => this.app.container.resolve(lifecycleRuntimeToken),
          this.app.container.resolve(serverFileRepositoryManagerToken),
          {
            baseUrl: this.app.config.get<string>('supportFeishu.baseUrl'),
            longConnection:
              this.app.config.get<boolean>('supportFeishu.longConnection') ??
              true,
          },
          this.app.container.resolve(loggingToken).getLogger('support-feishu'),
        ),
    );
  }

  override boot(): Promise<void> {
    // So `secrets rotate` reseals the app secret along with everything else.
    const database = this.app.container.resolve(databaseManagerToken);
    this.app.container.resolve(secretsServiceToken).registerStore(
      createSecretsTableStore({
        name: 'support-feishu',
        table: 'supportFeishuApps',
        columns: [
          {
            column: 'appSecret',
            purpose: FEISHU_SECRET_PURPOSE,
            aad: (row) => [String(row.id)],
          },
        ],
        connection: () => database.connection(),
      }),
    );
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const service = this.app.container.resolve(supportFeishuToken);
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app.support-feishu');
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
    const service = this.app.container.resolve(supportFeishuToken);
    service.disconnect();
    await this.schedule?.shutdown();
    await service.drain();
  }
}
