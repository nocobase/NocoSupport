import type { Application } from '@nocobase/app-server/application';
import { loggingToken } from '@nocobase/app-server/logging';
import {
  createSecretsTableStore,
  secretsServiceToken,
} from '@nocobase/app-server/secrets';
import { messagingToken } from '@nocobase/app-plugin-messaging/server';
import { databaseManagerToken } from '@nocobase/db';
import {
  createServiceToken,
  ServiceProvider,
} from '@nocobase/service-provider';

import {
  FEISHU_SECRET_PURPOSE,
  SupportFeishuService,
} from './support-feishu/service.js';

export const supportFeishuToken =
  createServiceToken<SupportFeishuService>('app/support-feishu');

/** The Feishu channel: holds the long connection (the messaging engine handles and sends its messages). */
export default class SupportFeishuProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-feishu';

  override register(): void {
    this.app.container.singleton(
      supportFeishuToken,
      () =>
        new SupportFeishuService(
          this.app.container.resolve(databaseManagerToken),
          this.app.container.resolve(secretsServiceToken),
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
    // Its messages are stored, handled and sent by the messaging engine, which drains and prunes every channel.
    this.app.container
      .resolve(messagingToken)
      .addChannel(this.app.container.resolve(supportFeishuToken));
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    await this.app.container.resolve(supportFeishuToken).connect();
  }

  override shutdown(): Promise<void> {
    this.app.container.resolve(supportFeishuToken).disconnect();
    return Promise.resolve();
  }
}
