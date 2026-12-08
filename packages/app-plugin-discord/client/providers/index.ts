import type { ClientApplication } from '@nocobase/app-client';
import type { ClientServiceProviderConstructor } from '@nocobase/app-client/plugins';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { messagingPlatformsToken } from '@nocobase/app-plugin-messaging/client';
import { ServiceProvider } from '@nocobase/service-provider';

import { DiscordConnectionForm } from '../components/connection-form.js';
import { DiscordMark } from '../components/mark.js';
import { DiscordWebhookConnectionForm } from '../components/webhook-form.js';
import {
  DISCORD_NS,
  DISCORD_PLATFORM,
  DISCORD_WEBHOOK_PLATFORM,
} from '../constants.js';
import {
  describeDiscordIdentity,
  describeDiscordWebhookIdentity,
} from '../identity.js';

/** The bot and a channel's webhook are two ways of connecting Discord: not yet connected, they are one Discord card. */
const DISCORD_FAMILY = {
  id: 'discord',
  title: { key: 'family.title', ns: DISCORD_NS },
} as const;

/**
 * Adds the Discord bot and Discord webhook connection forms to the Connections page, and tells messaging what Discord
 * calls a thread.
 */
export class DiscordFormProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = '@nocobase/app-plugin-discord/client';

  public override boot(): Promise<void> {
    this.app.container.resolve(connectionFormsToken).register({
      id: DISCORD_PLATFORM,
      title: { key: 'connection.title', ns: DISCORD_NS },
      description: { key: 'connection.description', ns: DISCORD_NS },
      Form: DiscordConnectionForm,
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
      family: DISCORD_FAMILY,
    });
    this.app.container.resolve(connectionFormsToken).register({
      id: DISCORD_WEBHOOK_PLATFORM,
      title: { key: 'webhook.title', ns: DISCORD_NS },
      description: { key: 'webhook.description', ns: DISCORD_NS },
      Form: DiscordWebhookConnectionForm,
      icon: DiscordMark,
      // A channel webhook can only post; it declares no capabilities to switch, so the page shows this one as always on.
      purposes: ['notifications'],
      capabilityDescriptions: {
        notifications: { key: 'webhook.capability', ns: DISCORD_NS },
      },
      account: { key: 'webhook.account', ns: DISCORD_NS },
      family: DISCORD_FAMILY,
      describeIdentity: describeDiscordWebhookIdentity,
      // Nothing is scheduled: its only runs would be tests.
      runs: false,
      defaultSettings: {},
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
