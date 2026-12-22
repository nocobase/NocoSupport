import type { ClientApplication } from '@nocobase/app-client';
import { defineClientPlugin } from '@nocobase/app-client/plugins';
import { ServiceProvider } from '@nocobase/service-provider';

import { registerSupportInbox } from '../../client/pages/inbox/register.js';

/** Adds the support feature to the inbox from `boot()`, once the in-app plugin has bound its lists, as the application does. */
class SupportInboxTestProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = 'nocosupport/test-inbox';

  public override boot(): Promise<void> {
    registerSupportInbox(this.app.container);
    return Promise.resolve();
  }
}

/** A test plugin standing in for the application's client service provider's inbox registration. */
export const supportInboxPlugin = defineClientPlugin({
  packageName: 'nocosupport-test-inbox',
  serviceProviders: [SupportInboxTestProvider],
});
