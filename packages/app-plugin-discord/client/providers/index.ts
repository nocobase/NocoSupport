import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { messagingPlatformsToken } from '@nocobase/app-plugin-messaging/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { DiscordConnectionForm } from '../components/connection-form.js';
import { DiscordMark } from '../components/mark.js';
import { DISCORD_NS, DISCORD_PLATFORM } from '../constants.js';

/** Adds the Discord connection form to the Connections page, and tells messaging what Discord calls a thread. */
export class DiscordFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-discord/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: DISCORD_PLATFORM,
      title: { key: 'connection.title', ns: DISCORD_NS },
      description: { key: 'connection.description', ns: DISCORD_NS },
      Form: DiscordConnectionForm,
      icon: DiscordMark,
      // What an application does with this connection: two-way chat, through messaging.
      purposes: ['messaging'],
      account: { key: 'connection.account', ns: DISCORD_NS },
      // Messages are pushed over the Gateway; nothing is scheduled, so there are no runs to show but tests.
      runs: false,
      defaultSettings: { staffRoleIds: [] },
    });
    this.app.container.resolve(messagingPlatformsToken).register({
      platform: DISCORD_PLATFORM,
      thread: { key: 'messaging.thread', ns: DISCORD_NS },
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  DiscordFormProvider,
];

export default serviceProviders;
