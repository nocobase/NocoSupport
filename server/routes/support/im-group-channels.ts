import {
  apiErrorResponses,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import { IM_GROUPS_SETTINGS } from '../../support/resources.js';
import { requireSettings, str, type SupportEnv } from './shared.js';

// Which group channels have groups to manage, for the sidebar: each has its own entry under Service > Channels, shown
// only for a channel that is connected or already has a group, with a count of the messages its page asks someone to
// deal with. Answers no settings, so a holder of the group chats item
// learns nothing of a connection beyond whether it is on.

const GROUP_CHANNELS = [
  { provider: 'feishu', table: 'supportFeishuApps' },
  { provider: 'slack', table: 'supportSlackApps' },
  { provider: 'discord', table: 'supportDiscordApps' },
  { provider: 'teams', table: 'supportTeamsApps' },
] as const;

const ChannelView = z.object({
  provider: z.enum(['feishu', 'slack', 'discord', 'teams']),
  connected: z.boolean().meta({ description: 'Saved and turned on.' }),
  groups: z.number().int().nonnegative(),
  pending: z.number().int().nonnegative().meta({
    description:
      'Messages waiting for their group to be bound, or that failed: what its page asks someone to deal with.',
  }),
});

export function imGroupChannelRoutes(deps: {
  database: DatabaseManager;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
}): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  routes.get(
    '/supportImGroups/channels',
    deps.authenticate,
    deps.authorization,
    requireSettings(IM_GROUPS_SETTINGS, 'read'),
    describeRoute({
      tags: ['Group chats'],
      summary:
        'List the group channels, whether each has groups to manage, and what waits',
      operationId: 'listSupportImGroupChannels',
      description: `Each of Feishu, Slack, Discord and Teams: whether it is connected, how many groups it has, and how many messages wait for a binding or failed. Requires \`${IM_GROUPS_SETTINGS}\` \`read\`.`,
      responses: {
        '200': dataResponse(z.array(ChannelView)),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const query = deps.database.connection().query;
      // A bounded configuration list, as each channel's own group list is.
      const groups = await query
        .selectFrom('supportImGroups')
        .select('provider')
        .execute();
      const pending = await query
        .selectFrom('supportImMessages')
        .select('provider')
        .where('state', 'in', ['waiting', 'failed'])
        .execute();
      const data = await Promise.all(
        GROUP_CHANNELS.map(async ({ provider, table }) => {
          const app = await query
            .selectFrom(table)
            .select('enabled')
            .executeTakeFirst();
          return {
            provider,
            connected: Boolean(app?.enabled),
            groups: groups.filter((row) => str(row.provider) === provider)
              .length,
            pending: pending.filter((row) => str(row.provider) === provider)
              .length,
          };
        }),
      );
      return c.json({ data, meta: { total: data.length } });
    },
  );
  return routes;
}
