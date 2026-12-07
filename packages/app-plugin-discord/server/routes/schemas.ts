import { z } from 'zod';

import type { DiscordPostableServer } from '../gateway.js';

export const ConnectionParams: z.ZodType<{ connectionId: string }> =
  z.strictObject({
    connectionId: z
      .string()
      .min(1)
      .meta({ description: 'The Discord bot connection’s id.' }),
  });

export const DiscordPostableServerSchema: z.ZodType<DiscordPostableServer> = z
  .object({
    serverId: z.string().meta({ description: 'The server’s Discord id.' }),
    serverName: z.string().meta({ description: 'The server’s name.' }),
    channels: z
      .array(
        z.object({
          id: z.string().meta({ description: 'The channel’s Discord id.' }),
          name: z.string().meta({ description: 'The channel’s name.' }),
        }),
      )
      .meta({
        description:
          'Its text and announcement channels the bot may see, send messages and embed links in.',
      }),
  })
  .meta({ ref: 'DiscordPostableServer' });
