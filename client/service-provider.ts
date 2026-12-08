import { ClientApplication, toasterToken } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionTabsToken } from '@nocobase/app-plugin-connections/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { ConnectionNotificationsTab } from './components/connection-notifications-tab.js';
import { createToaster } from './lib/toaster.js';

export class DefaultClientServiceProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = 'nocosupport/client';
  private previousDocumentTitle: string | undefined;

  public override register(): void {
    // What plugins and pages report through useToaster() reaches the Toaster in client/react-providers.ts from here.
    this.app.container.instance(toasterToken, createToaster());
  }

  public override boot(): Promise<void> {
    const configuredTitle = this.app.config.get<unknown>('app.title');
    const title =
      typeof configuredTitle === 'string' && configuredTitle.trim()
        ? configuredTitle.trim()
        : 'NocoSupport';
    this.previousDocumentTitle = document.title;
    document.title = title;
    // A Notifications card on the page of a connection that posts notifications, beside the messaging plugin's Chats
    // card: neither the Connections plugin nor the notification plugin offers one (see the component).
    this.app.container.resolve(connectionTabsToken).register({
      id: 'nocosupport.notifications',
      title: { key: 'connectionNotifications.title', ns: 'nocosupport' },
      purposes: ['notifications'],
      Component: ConnectionNotificationsTab,
    });
    return Promise.resolve();
  }

  public override shutdown(): Promise<void> {
    if (this.previousDocumentTitle !== undefined) {
      document.title = this.previousDocumentTitle;
    }
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  DefaultClientServiceProvider,
];

export default serviceProviders;
