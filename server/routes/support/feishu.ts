import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import {
  FEISHU_UNREACHABLE,
  FeishuApiError,
  type FeishuDomain,
} from '../../providers/support-feishu/gateway.js';
import {
  FEISHU_APP_ID,
  FEISHU_DISCONNECTED,
  type SupportFeishuService,
} from '../../providers/support-feishu/service.js';
import { FEISHU_SETTINGS } from '../../support/resources.js';
import {
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';
import { imGroupRoutes } from './im-groups.js';

// Feishu in settings: connecting the app and saying which group is which company. The app secret goes in here and never
// comes back out.

type Row = Record<string, unknown>;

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
  feishu: () => SupportFeishuService;
}

export function feishuRoutes(deps: FeishuRouteDeps): Hono<SupportEnv> {
  const { database, authenticate, authorization, accounts, feishu } = deps;
  const root = (): DatabaseConnection => database.connection();
  const routes = new Hono<SupportEnv>();

  // Disconnected, the app keeps only its service account: connecting again asks for the id and the secret.
  const appView = (app: Row | undefined) => ({
    configured: Boolean(app?.appSecret),
    appId: app?.appId ? str(app.appId) : null,
    domain: (app ? str(app.domain) : 'feishu') as FeishuDomain,
    enabled: Boolean(app?.enabled),
    botName: app?.botName ? str(app.botName) : null,
    demo: Boolean(app?.appSecret) && feishu().isDemoApp(app!),
    connection: feishu().connectionStatus,
  });

  routes.get(
    '/supportFeishu',
    authenticate,
    authorization,
    requireSettings(FEISHU_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'Read the Feishu connection',
      operationId: 'getSupportFeishu',
      description:
        'The secret is never answered. Requires `support.feishu` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: appView(await feishu().app()) }),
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
      const service = feishu();
      if (!service.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'FEISHU_SECRETS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message:
            'The application has no master keys to keep the secret with.',
        });
      const existing = await service.app();
      if (!input.appSecret && !existing?.appSecret)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'INVALID_INPUT',
          domain: SUPPORT_DOMAIN,
          message: 'Enter the app secret.',
          fieldViolations: [
            { field: 'appSecret', description: 'Enter the app secret.' },
          ],
        });
      const sealed = input.appSecret
        ? service.seal(input.appSecret)
        : str(existing?.appSecret);
      let bot: { openId: string; name: string };
      try {
        const credentials = input.appSecret
          ? {
              appId: input.appId,
              appSecret: input.appSecret,
              domain: input.domain,
            }
          : null;
        bot = await (
          credentials
            ? service.gatewayFor(credentials)
            : service.savedGateway(
                sealed,
                input.appId,
                input.domain,
                existing?.botName ? str(existing.botName) : null,
              )
        ).bot();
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
      const now = new Date();
      // Tickets need someone to have created them: the channel's own account, made once.
      const serviceUserId = existing
        ? str(existing.serviceUserId)
        : (await accounts.createServiceAccount({ name: 'Feishu' })).id;
      const values = {
        appId: input.appId,
        appSecret: sealed,
        domain: input.domain,
        enabled: input.enabled,
        botOpenId: bot.openId,
        botName: bot.name,
        serviceUserId,
        updatedAt: now,
      };
      if (existing)
        await root()
          .query.updateTable('supportFeishuApps')
          .set(values)
          .where('id', '=', FEISHU_APP_ID)
          .execute();
      else
        await root()
          .query.insertInto('supportFeishuApps')
          .values({ id: FEISHU_APP_ID, createdAt: now, ...values })
          .execute();
      await service.connect();
      return c.json({ data: appView(await service.app()) });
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
        'Closes the connection and clears what it was connected with: the App ID, the secret, the domain and the bot. The groups and their tickets stay, and so does the channel’s service account, which a later connection reuses. Nothing is received or sent until an app is connected again. Requires `support.feishu` `update`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => {
      const service = feishu();
      await root()
        .query.updateTable('supportFeishuApps')
        .set(FEISHU_DISCONNECTED)
        .where('id', '=', FEISHU_APP_ID)
        .execute();
      service.disconnect();
      return c.json({ data: appView(await service.app()) });
    },
  );

  routes.route(
    '/',
    imGroupRoutes({
      ...deps,
      base: 'supportFeishu',
      groupChats: true,
      operation: 'SupportFeishu',
      settings: FEISHU_SETTINGS,
      service: feishu,
      tag: tags[0],
    }),
  );

  return routes;
}
