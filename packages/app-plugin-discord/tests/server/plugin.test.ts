import {
  connectionPlatformsToken,
  type ConnectionPlatform,
  type ConnectionPlatformRegistry,
} from '@nocobase/app-plugin-connections/server';
import {
  notificationExtensionRegistryToken,
  type NotificationExtensionRegistry,
} from '@nocobase/app-plugin-notification';
import { ServiceContainer } from '@nocobase/service-provider';
import { describe, expect, it } from 'vitest';

import plugin from '../../server/index.js';
import { defineDiscordConfig } from '../../server/config.js';
import { discordInternalToken } from '../../server/internal.js';
import { DiscordNotificationChannel } from '../../server/notifications.js';
import { DiscordProvider } from '../../server/providers/discord.js';
import type { DefaultDiscordService } from '../../server/services/discord.js';

/** A container with what the provider's boot resolves, recording what it registers. */
function booted(withNotifications: boolean) {
  const container = new ServiceContainer();
  const platforms: string[] = [];
  const types: unknown[] = [];
  container.singleton(
    connectionPlatformsToken,
    () =>
      ({
        register: (platform: ConnectionPlatform) => platforms.push(platform.id),
      }) as unknown as ConnectionPlatformRegistry,
  );
  container.singleton(
    discordInternalToken,
    () =>
      ({
        platform: () => ({ id: 'discord' }),
        webhookPlatform: () => ({ id: 'discord-webhook' }),
      }) as unknown as DefaultDiscordService,
  );
  if (withNotifications)
    container.singleton(
      notificationExtensionRegistryToken,
      () =>
        ({
          registerChannelType: (type: unknown) => types.push(type),
        }) as unknown as NotificationExtensionRegistry,
    );
  return { container, platforms, types };
}

describe('@nocobase/app-plugin-discord', () => {
  it('declares its Server capabilities and a configuration section', () => {
    expect(plugin).toMatchObject({
      packageName: '@nocobase/app-plugin-discord',
      locales: expect.objectContaining({ 'en-US': expect.any(Function) }),
      serviceProviders: expect.any(Array),
      routes: expect.any(Array),
    });
    expect(defineDiscordConfig()).toBeDefined();
  });

  it('registers the bot and webhook platforms, and the notification channel type where notifications are', async () => {
    for (const withNotifications of [true, false]) {
      const { container, platforms, types } = booted(withNotifications);
      await new DiscordProvider({ container } as never).boot();
      expect(platforms).toEqual(['discord', 'discord-webhook']);
      expect(types).toEqual(
        withNotifications ? [DiscordNotificationChannel] : [],
      );
    }
  });
});
