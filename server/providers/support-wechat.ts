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
  SupportWechatService,
  WECHAT_SECRET_PURPOSE,
} from './support-wechat/service.js';

export const supportWechatToken =
  createServiceToken<SupportWechatService>('app/support-wechat');

const DRAIN_EVERY_MS = 5_000;
const PRUNE_EVERY_MS = 60 * 60_000;
/** WeCom says not to rely on its callbacks, and limits fetching without one strictly. */
const FETCH_EVERY_MS = 10 * 60_000;

/** The WeChat channel: WeCom calls in, and this drains what arrived and what is owed on a short schedule. */
export default class SupportWechatProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-wechat';
  private schedule?: ScheduleExecutor;

  override register(): void {
    this.app.container.singleton(
      supportWechatToken,
      () =>
        new SupportWechatService(
          this.app.container.resolve(databaseManagerToken),
          this.app.container.resolve(secretsServiceToken),
          () => this.app.container.resolve(lifecycleRuntimeToken),
          this.app.container.resolve(serverFileRepositoryManagerToken),
          { apiBase: this.app.config.get<string>('supportWechat.apiBase') },
          this.app.container.resolve(loggingToken).getLogger('support-wechat'),
        ),
    );
  }

  override boot(): Promise<void> {
    // So `secrets rotate` reseals these along with everything else.
    const database = this.app.container.resolve(databaseManagerToken);
    this.app.container.resolve(secretsServiceToken).registerStore(
      createSecretsTableStore({
        name: 'support-wechat',
        table: 'supportWechatApps',
        columns: ['appSecret', 'callbackToken', 'encodingAesKey'].map(
          (column) => ({
            column,
            purpose: WECHAT_SECRET_PURPOSE,
            aad: (row: Record<string, unknown>) => [String(row.id)],
          }),
        ),
        connection: () => database.connection(),
      }),
    );
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const service = this.app.container.resolve(supportWechatToken);
    this.schedule = this.app.container
      .resolve(jobExecutorServiceToken)
      .getScheduleExecutor('app.support-wechat');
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
    await this.schedule.addJob({
      name: 'fetch',
      options: { every: FETCH_EVERY_MS },
      payload: {},
      execute: () => service.syncAll(),
    });
    await this.schedule.setup();
  }

  override async shutdown(): Promise<void> {
    await this.schedule?.shutdown();
    await this.app.container.resolve(supportWechatToken).drain();
  }
}
