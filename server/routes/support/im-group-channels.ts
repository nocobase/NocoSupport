import {
  apiErrorResponses,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import { supportDiscordApp } from '../../support/discord-connection.js';
import { IM_GROUPS_SETTINGS } from '../../support/resources.js';
import { requireSettings, str, type SupportEnv } from './shared.js';

// Which group channels have groups to manage, for the sidebar: each has its own entry under Service > Channels, shown
// only for a channel that is connected or already has a group, with a count of the groups its page asks someone to deal
// with: a group not yet bound to a company, or one whose messages wait or failed. Answers no settings, so a holder of
// the group chats item learns nothing of a connection beyond whether it is on.

const GROUP_CHANNELS = [
  { provider: 'feishu', table: 'supportFeishuApps' },
  { provider: 'slack', table: 'supportSlackApps' },
  // Discord's connection is read from `connections` (`supportDiscordApp`).
  { provider: 'discord', table: null },
  { provider: 'teams', table: 'supportTeamsApps' },
] as const;

const ChannelView = z.object({
  provider: z.enum(['feishu', 'slack', 'discord', 'teams']),
  connected: z.boolean().meta({ description: 'Saved and turned on.' }),
  groups: z.number().int().nonnegative(),
  pending: z.number().int().nonnegative().meta({
    description:
      'Groups that need someone: not yet bound to a company, or with messages waiting or failed. A group counts once.',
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
      description: `Each of Feishu, Slack, Discord and Teams: whether it is connected, how many groups it has, and how many groups need someone: unbound, or with messages waiting or failed. Requires \`${IM_GROUPS_SETTINGS}\` \`read\`.`,
      responses: {
        '200': dataResponse(z.array(ChannelView)),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const query = deps.database.connection().query;
      // A bounded configuration list, as each channel's own group list is.
      const groups = await query
        .selectFrom('messagingChats')
        .select(['platform as provider', 'chatId', 'subjectId'])
        .execute();
      const pending = await query
        .selectFrom('messagingInbound')
        .select(['platform as provider', 'chatId'])
        .where('state', 'in', ['waiting', 'failed'])
        .execute();
      // The groups to deal with, each once: unbound, or holding messages that wait or failed.
      const needing = new Set(
        [...groups.filter((row) => !row.subjectId), ...pending].map(
          (row) => `${str(row.provider)}:${str(row.chatId)}`,
        ),
      );
      const data = await Promise.all(
        GROUP_CHANNELS.map(async ({ provider, table }) => {
          const app = table
            ? await query.selectFrom(table).select('enabled').executeTakeFirst()
            : await supportDiscordApp(deps.database.connection());
          return {
            provider,
            connected: Boolean(app?.enabled),
            groups: groups.filter((row) => str(row.provider) === provider)
              .length,
            pending: [...needing].filter((key) =>
              key.startsWith(`${provider}:`),
            ).length,
          };
        }),
      );
      return c.json({ data, meta: { total: data.length } });
    },
  );
  return routes;
}
