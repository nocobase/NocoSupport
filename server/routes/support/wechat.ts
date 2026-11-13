import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import type { Application } from '@nocobase/app-server/application';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineRootRoutes,
  describeRoute,
  type AppRootRouteContribution,
} from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { supportWechatToken } from '../../providers/support-wechat.js';
import {
  newCallbackToken,
  newEncodingAesKey,
} from '../../providers/support-wechat/crypto.js';
import {
  WECHAT_UNREACHABLE,
  WechatApiError,
} from '../../providers/support-wechat/gateway.js';
import {
  WECHAT_APP_ID,
  type SupportWechatService,
} from '../../providers/support-wechat/service.js';
import { WECHAT_SETTINGS } from '../../support/resources.js';
import { toDate } from '../../support/ticket-rows.js';
import { imGroupRoutes } from './im-groups.js';
import {
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';

// WeChat in settings, and the address WeCom calls. The secret goes in here and never comes back out; the callback's token
// and key are made here, and only whoever may change the settings can read them, to paste them into WeCom's console.

type Row = Record<string, unknown>;

const tags = ['WeChat channel'];
const CALLBACK_PATH = '/webhooks/wechat';

/**
 * WeCom's callback, at the application's root because it answers in WeCom's protocol. It is public because WeCom presents
 * no session: a GET is the check of the address, a POST is kept only when its signature and encryption are right.
 */
export const wechatWebhookRoutes: AppRootRouteContribution<Application> =
  defineRootRoutes((app) => {
    const router = new Hono();
    const wechat = () => app.container.resolve(supportWechatToken);
    const signed = (query: (name: string) => string | undefined) => ({
      signature: query('msg_signature'),
      timestamp: query('timestamp'),
      nonce: query('nonce'),
    });
    router.get(CALLBACK_PATH, async (c) => {
      const answer = await wechat().verifyCallback({
        ...signed((name) => c.req.query(name)),
        echostr: c.req.query('echostr'),
      });
      return answer === null ? c.text('Forbidden', 403) : c.text(answer, 200);
    });
    router.post(
      CALLBACK_PATH,
      // A callback says only that there is something to fetch.
      bodyLimit({
        maxSize: 64 * 1024,
        onError: (c) => c.text('Payload Too Large', 413),
      }),
      async (c) => {
        const kept = await wechat().accept(
          await c.req.text(),
          signed((name) => c.req.query(name)),
        );
        return kept ? c.text('', 200) : c.text('Unauthorized', 401);
      },
    );
    return router;
  });

const AppInput = z.strictObject({
  corpId: z.string().trim().min(1).max(64).meta({
    description: 'The enterprise’s ID in WeCom.',
  }),
  appSecret: z.string().trim().min(1).max(1024).optional().meta({
    description:
      'The secret of the self-built app that manages the accounts. Required the first time; left out, the saved one stays.',
  }),
  // No longer asked: the automatic replies go in the customer's language. Kept for older clients.
  locale: z.enum(['zh-CN', 'en-US']).optional(),
  enabled: z.boolean(),
});
const AppView = z
  .strictObject({
    configured: z.boolean(),
    enabled: z.boolean(),
    corpId: z.string().nullable(),
    locale: z.enum(['zh-CN', 'en-US']),
    lastCallbackAt: z.string().nullable(),
    connection: z.object({
      state: z.enum(['off', 'connecting', 'connected', 'error']),
      error: z.string().nullable(),
    }),
  })
  .meta({ ref: 'SupportWechatApp' });
const CallbackSetup = z
  .strictObject({
    path: z.string().meta({
      description: 'To add to the deployment’s public origin.',
    }),
    token: z.string(),
    encodingAesKey: z.string(),
  })
  .meta({ ref: 'SupportWechatCallbackSetup' });
const AccountParams = z.object({ openKfId: z.string().min(1).max(64) });

export interface WechatRouteDeps {
  database: DatabaseManager;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  accounts: UserAdministrationService;
  publicBasePath: () => string;
  wechat: () => SupportWechatService;
}

const refused = (error: unknown) => {
  if (!(error instanceof WechatApiError)) return error;
  return error.code === WECHAT_UNREACHABLE
    ? new ApiError({
        status: 'FAILED_PRECONDITION',
        reason: 'WECHAT_UNREACHABLE',
        domain: SUPPORT_DOMAIN,
        message: 'WeCom could not be reached from this server.',
      })
    : new ApiError({
        status: 'INVALID_ARGUMENT',
        reason: 'WECHAT_REFUSED',
        domain: SUPPORT_DOMAIN,
        message: 'WeCom refused this.',
        metadata: { code: error.code },
      });
};

export function wechatRoutes(deps: WechatRouteDeps): Hono<SupportEnv> {
  const { database, authenticate, authorization, accounts, wechat } = deps;
  const root = (): DatabaseConnection => database.connection();
  const routes = new Hono<SupportEnv>();

  const appView = (app: Row | undefined) => ({
    configured: Boolean(app),
    enabled: Boolean(app?.enabled),
    corpId: app ? str(app.corpId) : null,
    locale: app?.locale === 'en-US' ? 'en-US' : 'zh-CN',
    lastCallbackAt: toDate(app?.lastCallbackAt)?.toISOString() ?? null,
    // WeCom calls in, so there is no connection to report beyond whether it is on.
    connection: { state: app?.enabled ? 'connected' : 'off', error: null },
  });

  routes.get(
    '/supportWechat',
    authenticate,
    authorization,
    requireSettings(WECHAT_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'Read the WeChat connection',
      operationId: 'getSupportWechat',
      description:
        'The secret is never answered. Requires `support.wechat` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: appView(await wechat().app()) }),
  );

  routes.get(
    '/supportWechat/callbackSetup',
    authenticate,
    authorization,
    requireSettings(WECHAT_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Read what to paste into WeCom’s console',
      operationId: 'getSupportWechatCallbackSetup',
      description:
        'The callback’s path, token and key. Requires `support.wechat` `update`.',
      responses: {
        '200': dataResponse(CallbackSetup.nullable()),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const service = wechat();
      const app = await service.app();
      return c.json({
        data: app
          ? {
              path: `${deps.publicBasePath().replace(/\/$/u, '')}${CALLBACK_PATH}`,
              token: service.open(str(app.callbackToken)),
              encodingAesKey: service.open(str(app.encodingAesKey)),
            }
          : null,
      });
    },
  );

  routes.put(
    '/supportWechat',
    authenticate,
    authorization,
    requireSettings(WECHAT_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Connect the WeChat channel',
      operationId: 'setSupportWechat',
      description:
        'Signs the app in with WeCom before saving. Requires `support.wechat` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'WeCom refused (`WECHAT_REFUSED`; `metadata.code` is its own code), could not be reached (`WECHAT_UNREACHABLE`), the secret is missing, or the application has no master keys (`WECHAT_SECRETS_NOT_CONFIGURED`).',
        ),
      },
    }),
    apiValidator('json', AppInput),
    async (c) => {
      const input = c.req.valid('json');
      const service = wechat();
      if (!service.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'WECHAT_SECRETS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message:
            'The application has no master keys to keep the secret with.',
        });
      const existing = await service.app();
      if (!input.appSecret && !existing)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'INVALID_INPUT',
          domain: SUPPORT_DOMAIN,
          message: 'Enter the secret.',
          fieldViolations: [
            { field: 'appSecret', description: 'Enter this secret.' },
          ],
        });
      const appSecret =
        input.appSecret ?? service.open(str(existing?.appSecret));
      try {
        await service
          .gatewayFor({ corpId: input.corpId, appSecret })
          .signIn(true);
      } catch (error) {
        throw refused(error);
      }
      const now = new Date();
      const values = {
        corpId: input.corpId,
        appSecret: service.seal(appSecret),
        ...(input.locale ? { locale: input.locale } : {}),
        enabled: input.enabled,
        updatedAt: now,
      };
      if (existing)
        await root()
          .query.updateTable('supportWechatApps')
          .set(values)
          .where('id', '=', WECHAT_APP_ID)
          .execute();
      else
        await root()
          .query.insertInto('supportWechatApps')
          .values({
            id: WECHAT_APP_ID,
            callbackToken: service.seal(newCallbackToken()),
            encodingAesKey: service.seal(newEncodingAesKey()),
            // Tickets need someone to have created them: the channel's own account, made once.
            serviceUserId: (
              await accounts.createServiceAccount({ name: 'WeChat' })
            ).id,
            createdAt: now,
            ...values,
          })
          .execute();
      return c.json({ data: appView(await service.app()) });
    },
  );

  const notConnected = () =>
    new ApiError({
      status: 'NOT_FOUND',
      reason: 'WECHAT_NOT_CONFIGURED',
      domain: SUPPORT_DOMAIN,
      message: 'Connect the channel first.',
    });

  routes.get(
    '/supportWechat/accounts',
    authenticate,
    authorization,
    requireSettings(WECHAT_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'List the customer service accounts the app manages',
      operationId: 'listSupportWechatAccounts',
      description:
        'Asked of WeCom each time. Requires `support.wechat` `read`.',
      responses: {
        '200': dataResponse(
          z.array(z.object({ openKfId: z.string(), name: z.string() })),
        ),
        ...apiErrorResponses,
        '400': apiErrorResponse(400, 'WeCom refused (`WECHAT_REFUSED`).'),
      },
    }),
    async (c) => {
      const service = wechat();
      const app = await service.app();
      if (!app) throw notConnected();
      try {
        return c.json({ data: await service.accounts(app) });
      } catch (error) {
        throw refused(error);
      }
    },
  );

  routes.post(
    '/supportWechat/accounts/:openKfId/link',
    authenticate,
    authorization,
    requireSettings(WECHAT_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Get the link customers open to write to an account',
      operationId: 'getSupportWechatAccountLink',
      description: 'Requires `support.wechat` `update`.',
      responses: {
        '200': dataResponse(z.object({ url: z.string() })),
        ...apiErrorResponses,
        '400': apiErrorResponse(400, 'WeCom refused (`WECHAT_REFUSED`).'),
      },
    }),
    apiValidator('param', AccountParams),
    async (c) => {
      const service = wechat();
      const app = await service.app();
      if (!app) throw notConnected();
      try {
        return c.json({
          data: {
            url: await service
              .gatewayOf(app)
              .contactLink(c.req.valid('param').openKfId),
          },
        });
      } catch (error) {
        throw refused(error);
      }
    },
  );

  routes.delete(
    '/supportWechat',
    authenticate,
    authorization,
    requireSettings(WECHAT_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Disconnect the WeChat channel',
      operationId: 'deleteSupportWechat',
      description:
        'Deletes the connection: the WeCom ID, the secret and the callback’s token and key. The groups, their bindings and their tickets stay; nothing is received or sent until it is connected again, which asks for everything anew. Requires `support.wechat` `update`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => {
      await root().transaction(async (connection) => {
        await connection.query
          .deleteFrom('supportWechatApps')
          .where('id', '=', WECHAT_APP_ID)
          .execute();
      });
      return c.json({ data: appView(undefined) });
    },
  );

  routes.route(
    '/',
    imGroupRoutes({
      ...deps,
      base: 'supportWechat',
      operation: 'SupportWechat',
      settings: WECHAT_SETTINGS,
      service: wechat,
      tag: tags[0],
    }),
  );

  return routes;
}
