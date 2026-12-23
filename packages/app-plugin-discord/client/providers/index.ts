import { lazy } from 'react';
import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { messagingPlatformsToken } from '@nocobase/app-plugin-messaging/client';
import { notificationChannelTypesToken } from '@nocobase/app-plugin-notification/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { DiscordMark } from '../components/mark.js';
import { DISCORD_NS, DISCORD_PLATFORM } from '../constants.js';
import { describeDiscordIdentity } from '../identity.js';

/**
 * Adds the Discord connection form to the Connections page,
 * tells messaging what Discord calls a thread, and names its notification channel on the settings page.
 */
export class DiscordFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-discord/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: DISCORD_PLATFORM,
      title: { key: 'connection.title', ns: DISCORD_NS },
      description: { key: 'connection.description', ns: DISCORD_NS },
      // Loaded when the Connections page first shows it: no other page needs it.
      Form: lazy(() =>
        import('../components/connection-form.js').then((module) => ({
          default: module.DiscordConnectionForm,
        })),
      ),
      icon: DiscordMark,
      // What an application does with this connection: two-way chat, through messaging, and posting notifications.
      purposes: ['messaging', 'notifications'],
      // What each capability the server side declares lets the application do, under its switch.
      capabilityDescriptions: {
        messaging: { key: 'capabilities.messaging', ns: DISCORD_NS },
        notifications: { key: 'capabilities.notifications', ns: DISCORD_NS },
      },
      account: { key: 'connection.account', ns: DISCORD_NS },
      // The identity line on its card, from what the last test found.
      describeIdentity: describeDiscordIdentity,
      // Messages are pushed over the Gateway; nothing is scheduled, so there are no runs to show but tests.
      runs: false,
      defaultSettings: { staffRoleIds: [] },
    });
    this.app.container.resolve(messagingPlatformsToken).register({
      platform: DISCORD_PLATFORM,
      thread: { key: 'messaging.thread', ns: DISCORD_NS },
    });
    // The notification settings page names a channel by its type's id unless the client registers a display for it: the
    // server's label is not shown for a type that is its own message family.
    this.app.container.resolve(notificationChannelTypesToken).register({
      type: DISCORD_PLATFORM,
      title: {
        key: 'connection.title',
        ns: DISCORD_NS,
        defaultValue: 'Discord',
      },
      icon: DiscordMark,
    });
    return Promise.resolve();
  }
}

const serviceProviders: readonly ClientServiceProviderConstructor[] = [
  DiscordFormProvider,
];

export default serviceProviders;
