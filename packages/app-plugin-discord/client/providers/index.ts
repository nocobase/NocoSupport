import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { DiscordConnectionForm } from '../components/connection-form.js';
import { DISCORD_NS, DISCORD_PLATFORM } from '../constants.js';

/** Adds the Discord connection form to the Connections page. */
export class DiscordFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-discord/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: DISCORD_PLATFORM,
      title: { key: 'connection.title', ns: DISCORD_NS },
      description: { key: 'connection.description', ns: DISCORD_NS },
      Form: DiscordConnectionForm,
      defaultSettings: { staffRoleIds: [] },
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  DiscordFormProvider,
];

export default serviceProviders;
