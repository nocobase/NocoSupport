import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { DefaultDiscordService } from './services/discord.js';

/** The implementation behind `discordToken`, with what only this plugin's own code uses. */
export const discordInternalToken: ServiceToken<DefaultDiscordService> =
  createServiceToken<DefaultDiscordService>(
    '@nocobase/app-plugin-discord/internal',
  );
