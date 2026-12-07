import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionTabsToken } from '@nocobase/app-plugin-connections/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { MessagingChatsTab } from '../components/chats-tab.js';
import { MESSAGING_NS } from '../constants.js';
import {
  DefaultMessagingPlatformRegistry,
  messagingPlatformsToken,
} from '../registry.js';

/**
 * Binds the registry of messaging platforms and adds the Chats card to the page of a connection whose platform is for
 * messaging.
 */
export class MessagingTabsProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-messaging/client';

  public override register(): void {
    this.app.container.singleton(
      messagingPlatformsToken,
      () => new DefaultMessagingPlatformRegistry(),
    );
  }

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionTabsToken).register({
      id: 'messaging.chats',
      title: { key: 'chats.title', ns: MESSAGING_NS },
      purposes: ['messaging'],
      Component: MessagingChatsTab,
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  MessagingTabsProvider,
];

export default serviceProviders;
