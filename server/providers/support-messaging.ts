import { serverFileRepositoryManagerToken } from '@nocobase/app-plugin-file/server';
import { messagingToken } from '@nocobase/app-plugin-messaging/server';
import type { Application } from '@nocobase/app-server/application';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';

import { queueImDeliveriesWith } from '../support/im-outbox.js';
import { lifecycleRuntimeToken } from './lifecycles.js';
import { ticketMessagingHandler } from './support-im/ticket-handler.js';

/**
 * Support's part in the messaging engine: what a message in a customer's chat means (a ticket opened or continued), and
 * the engine through which a ticket's replies are queued to its chat. The channels themselves are added by their own
 * providers.
 */
export default class SupportMessagingProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-messaging';

  override boot(): Promise<void> {
    const { container } = this.app;
    const messaging = container.resolve(messagingToken);
    messaging.handle(
      ticketMessagingHandler({
        database: container.resolve(databaseManagerToken),
        runtime: () => container.resolve(lifecycleRuntimeToken),
        files: () => container.resolve(serverFileRepositoryManagerToken),
      }),
    );
    queueImDeliveriesWith(messaging);
    return Promise.resolve();
  }
}
