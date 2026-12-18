import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import {
  connectionsToken,
  isConnectionsError,
  type ConnectionRecord,
  type ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  newCallbackToken,
  newEncodingAesKey,
  WECHAT_UNREACHABLE,
  WechatApiError,
  wechatToken,
  type WechatService,
} from '@nocobase/app-plugin-wechat/server';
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
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  supportWechatToken,
  type SupportWechat,
} from '../../providers/support-wechat.js';
import { WECHAT_SETTINGS } from '../../support/resources.js';
import { imGroupRoutes } from './im-groups.js';
import {
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';

// WeChat in settings, and the address WeCom calls. The secret goes in here and never comes back out; the callback's token
// and key are made here, and only whoever may change the settings can read them, to paste them into WeCom's console. The
// connection is support's row of `connections` (`@nocobase/app-plugin-wechat`), so the same connection shows on System
// settings › Connections › All connections too; the service account and the locale stay support's.

const tags = ['WeChat channel'];
const CALLBACK_PATH = '/webhooks/wechat';

/**
 * WeCom's callback, at the application's root because it answers in WeCom's protocol, and at the address WeCom's console
 * already holds. It is public because WeCom presents no session: a GET is the check of the address, answered with the
 * plugin's check for support's connection; a POST goes into the connection's webhook inbox
 * (`connectionsToken.receive`), which keeps it only when its signature and encryption are right and fetches later.
 */
export const wechatWebhookRoutes: AppRootRouteContribution<Application> =
  defineRootRoutes((app) => {
    const router = new Hono();
    const support = () => app.container.resolve(supportWechatToken);
    router.get(CALLBACK_PATH, async (c) => {
      const answer = await app.container
        .resolve(wechatToken)
        .verifyAddress(support().connectionId, {
          signature: c.req.query('msg_signature'),
          timestamp: c.req.query('timestamp'),
          nonce: c.req.query('nonce'),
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
        try {
          await app.container
            .resolve(connectionsToken)
            .receive(support().connectionId, {
              headers: c.req.header(),
              body: await c.req.text(),
              url: c.req.url,
            });
        } catch (error) {
          if (isConnectionsError(error)) return c.text('Unauthorized', 401);
          throw error;
        }
        return c.text('', 200);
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
  wechat: () => SupportWechat;
  plugin: () => WechatService;
  connections: () => ConnectionsService;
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
  const { authenticate, authorization, accounts, wechat } = deps;
  const routes = new Hono<SupportEnv>();

  const appView = async (record: ConnectionRecord | undefined) => {
    const support = wechat();
    const lastCallbackAt = record ? await support.lastCallbackAt() : null;
    return {
      configured: Boolean(record),
      enabled: Boolean(record?.enabled),
      corpId: record ? str(record.settings.corpId) : null,
      locale: await support.locale(),
      lastCallbackAt: lastCallbackAt?.toISOString() ?? null,
      // WeCom calls in, so there is no connection to report beyond whether it is on.
      connection: {
        state: record?.enabled ? ('connected' as const) : ('off' as const),
        error: null,
      },
    };
  };

  routes.get(
    '/supportWechat',
    authenticate,
    authorization,
    requireSettings(WECHAT_SETTINGS, 'read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'Read the WeChat connection',
      operationId: 'getSupportWechat',
      description:
        'The secret is never answered. Requires `support.wechat` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: await appView(await wechat().record()) }),
  );

  routes.get(
    '/supportWechat/callbackSetup',
    authenticate,
    authorization,
    requireSettings(WECHAT_SETTINGS, 'update'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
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
      const open = await wechat().open();
      // The answer holds the secret in plain text: never kept by a browser or a shared cache.
      c.header('Cache-Control', 'private, no-store');
      return c.json({
        data: open
          ? {
              path: `${deps.publicBasePath().replace(/\/$/u, '')}${CALLBACK_PATH}`,
              token: open.secrets.callbackToken ?? '',
              encodingAesKey: open.secrets.encodingAesKey ?? '',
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
      const support = wechat();
      const connections = deps.connections();
      if (!connections.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'WECHAT_SECRETS_NOT_CONFIGURED',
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
          message: 'Enter the secret.',
          fieldViolations: [
            { field: 'appSecret', description: 'Enter this secret.' },
          ],
        });
      const saved = existing ? await support.open() : undefined;
      const appSecret = input.appSecret ?? saved?.secrets.appSecret ?? '';
      try {
        await deps.plugin().inspect({ corpId: input.corpId, appSecret });
      } catch (error) {
        throw refused(error);
      }
      // Tickets need someone to have created them: the channel's own account, made once per connection.
      if (!(await support.serviceUserId()))
        await support.setServiceUserId(
          (await accounts.createServiceAccount({ name: 'WeChat' })).id,
        );
      if (input.locale) await support.setLocale(input.locale);
      // The callback's token and key are made once and kept, so what was pasted into WeCom's console stays right.
      const secrets = {
        ...(input.appSecret ? { appSecret: input.appSecret } : {}),
        ...(saved?.secrets.callbackToken
          ? {}
          : { callbackToken: newCallbackToken() }),
        ...(saved?.secrets.encodingAesKey
          ? {}
          : { encodingAesKey: newEncodingAesKey() }),
      };
      const values = {
        name: 'WeCom',
        enabled: input.enabled,
        settings: { corpId: input.corpId },
      };
      if (existing)
        await connections.update(id, {
          ...values,
          ...(Object.keys(secrets).length ? { secrets } : {}),
        });
      else
        await connections.create({
          id,
          platform: 'wechat',
          ...values,
          secrets: { appSecret, ...secrets },
        });
      // What signing in proved, as the connection's identity.
      await connections.test(id);
      return c.json({ data: await appView(await support.record()) });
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
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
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
      const support = wechat();
      if (!(await support.record())) throw notConnected();
      try {
        return c.json({
          data: await (
            await deps.plugin().client(support.connectionId)
          ).accounts(),
        });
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
      const support = wechat();
      if (!(await support.record())) throw notConnected();
      try {
        return c.json({
          data: {
            url: await (
              await deps.plugin().client(support.connectionId)
            ).contactLink(c.req.valid('param').openKfId),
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
      const support = wechat();
      // Support keeps its id for the next connection.
      await support.remove();
      await support.setServiceUserId(null);
      return c.json({ data: await appView(undefined) });
    },
  );

  routes.route(
    '/',
    imGroupRoutes({
      ...deps,
      base: 'supportWechat',
      operation: 'SupportWechat',
      settings: WECHAT_SETTINGS,
      service: () => wechat().channel(),
      tag: tags[0],
    }),
  );

  return routes;
}
