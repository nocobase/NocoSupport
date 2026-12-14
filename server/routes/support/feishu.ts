import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import type {
  ConnectionRecord,
  ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  FEISHU_UNREACHABLE,
  FeishuApiError,
  type FeishuBotIdentity,
  type FeishuDomain,
  type FeishuService,
} from '@nocobase/app-plugin-feishu/server';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import type { SupportFeishu } from '../../providers/support-feishu.js';
import { FEISHU_SETTINGS } from '../../support/resources.js';
import {
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';
import { imGroupRoutes } from './im-groups.js';

// Feishu in settings: connecting the app and saying which group is which company. The app secret goes in here and never
// comes back out. The connection is support's row of `connections` (`@nocobase/app-plugin-feishu`), so the same
// connection shows on System settings › Connections › All connections too; the service account stays support's.

const tags = ['Feishu channel'];
const AppInput = z.strictObject({
  appId: z.string().trim().min(1).max(255),
  appSecret: z.string().min(1).max(1024).optional().meta({
    description: 'Required the first time; left out, the saved one stays.',
  }),
  domain: z.enum(['feishu', 'lark']),
  enabled: z.boolean(),
});
const AppView = z
  .strictObject({
    configured: z.boolean(),
    appId: z.string().nullable(),
    domain: z.enum(['feishu', 'lark']),
    enabled: z.boolean(),
    botName: z.string().nullable(),
    demo: z.boolean().meta({
      description:
        'The demo dataset’s connection, which plays Feishu without reaching it; saving an app of one’s own replaces it.',
    }),
    connection: z.object({
      state: z.enum(['off', 'connecting', 'connected', 'error']),
      error: z.string().nullable(),
    }),
  })
  .meta({ ref: 'SupportFeishuApp' });
export interface FeishuRouteDeps {
  database: DatabaseManager;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  accounts: UserAdministrationService;
  feishu: () => SupportFeishu;
  plugin: () => FeishuService;
  connections: () => ConnectionsService;
}

export function feishuRoutes(deps: FeishuRouteDeps): Hono<SupportEnv> {
  const { authenticate, authorization, accounts, feishu } = deps;
  const routes = new Hono<SupportEnv>();

  // Disconnected, there is no connection: connecting again asks for the id and the secret.
  const appView = async (record: ConnectionRecord | undefined) => ({
    configured: Boolean(record),
    appId: record ? str(record.settings.appId) || null : null,
    domain: (record?.settings.domain === 'lark'
      ? 'lark'
      : 'feishu') satisfies FeishuDomain,
    enabled: Boolean(record?.enabled),
    botName: record ? str(record.identity?.name) || record.name : null,
    demo: record ? await feishu().isDemo() : false,
    connection: feishu().channel().connectionStatus,
  });

  routes.get(
    '/supportFeishu',
    authenticate,
    authorization,
    requireSettings(FEISHU_SETTINGS, 'read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'Read the Feishu connection',
      operationId: 'getSupportFeishu',
      description:
        'The secret is never answered. Requires `support.feishu` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: await appView(await feishu().record()) }),
  );

  routes.put(
    '/supportFeishu',
    authenticate,
    authorization,
    requireSettings(FEISHU_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Connect the Feishu app',
      operationId: 'setSupportFeishu',
      description:
        'Checks the credentials with Feishu before saving them, then opens the connection. Requires `support.feishu` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'Feishu refused the credentials (`FEISHU_CREDENTIALS_REFUSED`; `metadata.code` is its own code), could not be reached (`FEISHU_UNREACHABLE`), a secret is missing, or the application has no master keys (`FEISHU_SECRETS_NOT_CONFIGURED`).',
        ),
      },
    }),
    apiValidator('json', AppInput),
    async (c) => {
      const input = c.req.valid('json');
      const support = feishu();
      const connections = deps.connections();
      if (!connections.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'FEISHU_SECRETS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message:
            'The application has no master keys to keep the secret with.',
        });
      const id = support.connectionId;
      const existing = await support.record();
      if (!input.appSecret && !existing)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'INVALID_INPUT',
          domain: SUPPORT_DOMAIN,
          message: 'Enter the app secret.',
          fieldViolations: [
            { field: 'appSecret', description: 'Enter the app secret.' },
          ],
        });
      const appSecret =
        input.appSecret ??
        (await connections.open(id))?.secrets.appSecret ??
        '';
      let bot: FeishuBotIdentity;
      try {
        bot = await deps.plugin().inspect(
          { appId: input.appId, appSecret, domain: input.domain },
          {
            name: existing
              ? str(existing.identity?.name) || existing.name
              : null,
          },
        );
      } catch (error) {
        if (!(error instanceof FeishuApiError)) throw error;
        if (error.code === FEISHU_UNREACHABLE)
          throw new ApiError({
            status: 'FAILED_PRECONDITION',
            reason: 'FEISHU_UNREACHABLE',
            domain: SUPPORT_DOMAIN,
            message: 'Feishu could not be reached from this server.',
          });
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'FEISHU_CREDENTIALS_REFUSED',
          domain: SUPPORT_DOMAIN,
          message: 'Feishu refused these credentials.',
          metadata: { code: error.code },
        });
      }
      // Tickets need someone to have created them: the channel's own account, made once and kept across disconnecting.
      if (!(await support.serviceUserId()))
        await support.setServiceUserId(
          (await accounts.createServiceAccount({ name: 'Feishu' })).id,
        );
      const values = {
        name: bot.name,
        enabled: input.enabled,
        settings: { appId: input.appId, domain: input.domain },
        ...(input.appSecret ? { secrets: { appSecret: input.appSecret } } : {}),
      };
      // Saving opens the long connection (the connection's `start`).
      if (existing) await connections.update(id, values);
      else
        await connections.create({
          id,
          platform: 'feishu',
          ...values,
          secrets: { appSecret },
        });
      // The bot as it was just checked: who mentions it.
      await connections.test(id);
      return c.json({ data: await appView(await support.record()) });
    },
  );

  routes.delete(
    '/supportFeishu',
    authenticate,
    authorization,
    requireSettings(FEISHU_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Disconnect the Feishu app',
      operationId: 'deleteSupportFeishu',
      description:
        'Closes the connection and deletes it: the App ID, the secret, the domain and the bot. The groups and their tickets stay, and so does the channel’s service account, which a later connection reuses. Nothing is received or sent until an app is connected again. Requires `support.feishu` `update`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => {
      const support = feishu();
      // Removing it closes the long connection (the connection's `stop`); support keeps its id for the next one.
      await support.remove();
      support.channel().disconnect();
      return c.json({ data: await appView(undefined) });
    },
  );

  routes.route(
    '/',
    imGroupRoutes({
      ...deps,
      base: 'supportFeishu',
      operation: 'SupportFeishu',
      settings: FEISHU_SETTINGS,
      service: () => feishu().channel(),
      tag: tags[0],
    }),
  );

  return routes;
}
