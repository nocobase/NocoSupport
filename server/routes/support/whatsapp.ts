import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import {
  connectionsToken,
  isConnectionsError,
  type ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  ChannelError,
  whatsappToken,
  type NumberStanding,
  type WhatsappService,
} from '@nocobase/app-plugin-whatsapp/server';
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
  supportWhatsappToken,
  type SupportWhatsapp,
} from '../../providers/support-whatsapp.js';
import { toDate } from '../../support/ticket-rows.js';
import { WHATSAPP_SETTINGS } from '../../support/resources.js';
import { imGroupRoutes } from './im-groups.js';
import {
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';

// WhatsApp in settings, and Meta's webhook. The tokens go in here and never come back out, but for the verify token, which
// whoever may change the settings needs in order to paste it into Meta's dashboard. The connection is support's row of
// `connections` (`@nocobase/app-plugin-whatsapp`), so the same connection shows on System settings › Integrations ›
// Connections too; the service account and the locale stay support's.

const tags = ['WhatsApp channel'];
const WEBHOOK_PATH = '/webhooks/whatsapp';

/**
 * Meta's webhook, at the application's root because it answers in Meta's protocol, and at the address administrators
 * already gave Meta before WhatsApp was a connection. It is public because Meta presents no session: a GET is the
 * subscription check, answered with the challenge only for the connection's verify token (`whatsappToken`, as the
 * connections webhook route takes only POST); a POST goes into the connection's webhook inbox
 * (`connectionsToken.receive`), which keeps it only when its signature is the app secret's HMAC of the raw body and
 * hands it to the channel shortly after.
 */
export const whatsappWebhookRoutes: AppRootRouteContribution<Application> =
  defineRootRoutes((app) => {
    const router = new Hono();
    const support = () => app.container.resolve(supportWhatsappToken);
    router.get(WEBHOOK_PATH, async (c) => {
      const challenge = await app.container
        .resolve(whatsappToken)
        .verifySubscription(support().connectionId, {
          mode: c.req.query('hub.mode'),
          verifyToken: c.req.query('hub.verify_token'),
          challenge: c.req.query('hub.challenge'),
        });
      if (challenge === null) return c.text('Forbidden', 403);
      return c.text(challenge, 200);
    });
    router.post(
      WEBHOOK_PATH,
      // A delivery is a few kilobytes; Meta never sends media inline.
      bodyLimit({
        maxSize: 3 * 1024 * 1024,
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
          // Turned off, it is taken and dropped, as Meta would otherwise send it again; never connected, it is refused.
          if (isConnectionsError(error, 'CONNECTION_NOT_FOUND'))
            return (await support().record())
              ? c.text('OK', 200)
              : c.text('Unauthorized', 401);
          if (isConnectionsError(error, 'WEBHOOK_REFUSED'))
            return c.text('Unauthorized', 401);
          throw error;
        }
        return c.text('OK', 200);
      },
    );
    return router;
  });

const AppInput = z.strictObject({
  phoneNumberId: z.string().trim().min(1).max(255),
  wabaId: z.string().trim().max(255).optional().meta({
    description: 'The business account the templates are read from.',
  }),
  accessToken: z.string().trim().min(1).max(4096).optional().meta({
    description: 'Required the first time; left out, the saved one stays.',
  }),
  appSecret: z.string().trim().min(1).max(1024).optional().meta({
    description: 'Required the first time; left out, the saved one stays.',
  }),
  // No longer asked: the automatic replies go in the customer's language. Kept for older clients.
  locale: z.enum(['zh-CN', 'en-US']).optional(),
  enabled: z.boolean(),
});
const AppView = z
  .strictObject({
    configured: z.boolean(),
    phoneNumberId: z.string().nullable(),
    wabaId: z.string().nullable(),
    templatesSyncedAt: z.string().nullable(),
    templatesSyncError: z.string().nullable(),
    displayPhone: z.string().nullable(),
    displayName: z.string().nullable(),
    locale: z.enum(['zh-CN', 'en-US']),
    enabled: z.boolean(),
    lastWebhookAt: z.string().nullable(),
    connection: z.object({
      state: z.enum(['off', 'connecting', 'connected', 'error']),
      error: z.string().nullable(),
    }),
  })
  .meta({ ref: 'SupportWhatsappApp' });
const WebhookSetup = z
  .strictObject({
    path: z.string().meta({
      description: 'To add to the deployment’s public origin.',
    }),
    verifyToken: z.string(),
  })
  .meta({ ref: 'SupportWhatsappWebhookSetup' });

const TemplateView = z
  .strictObject({
    id: z.string(),
    name: z.string(),
    language: z.string(),
    category: z.string(),
    status: z.string(),
    obstacle: z.string().nullable().meta({
      description: 'Why it cannot be sent from a ticket; null when it can.',
    }),
  })
  .meta({ ref: 'SupportWhatsappTemplate' });

export interface WhatsappRouteDeps {
  database: DatabaseManager;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  accounts: UserAdministrationService;
  publicBasePath: () => string;
  whatsapp: () => SupportWhatsapp;
  plugin: () => WhatsappService;
  connections: () => ConnectionsService;
}

export function whatsappRoutes(deps: WhatsappRouteDeps): Hono<SupportEnv> {
  const { authenticate, authorization, accounts, whatsapp } = deps;
  const routes = new Hono<SupportEnv>();

  const appView = async (support: SupportWhatsapp) => {
    const record = await support.record();
    if (!record)
      return {
        configured: false,
        phoneNumberId: null,
        wabaId: null,
        templatesSyncedAt: null,
        templatesSyncError: null,
        displayPhone: null,
        displayName: null,
        locale: (await support.supportRow()).locale as 'zh-CN' | 'en-US',
        enabled: false,
        lastWebhookAt: null,
        connection: { state: 'off' as const, error: null },
      };
    const plugin = deps.plugin();
    const identity = record.identity ?? {};
    const sync = await plugin.templateSync(record.id);
    const kept = await support.supportRow();
    // The inbox keeps when Meta last called; what support kept before the inbox did still counts until then.
    const received = [
      await plugin.lastWebhookAt(record.id),
      toDate(kept.lastWebhookAt),
    ]
      .filter((date): date is Date => date instanceof Date)
      .sort((a, b) => b.getTime() - a.getTime())[0];
    return {
      configured: true,
      phoneNumberId: str(record.settings.phoneNumberId) || null,
      wabaId: str(record.settings.wabaId) || null,
      templatesSyncedAt: sync.syncedAt?.toISOString() ?? null,
      templatesSyncError: sync.error ? sync.error.slice(0, 64) : null,
      displayPhone: str(identity.displayPhone) || null,
      displayName: str(identity.name) || null,
      locale: kept.locale as 'zh-CN' | 'en-US',
      enabled: record.enabled,
      lastWebhookAt: received?.toISOString() ?? null,
      // Meta calls in, so there is no connection to report beyond whether it is on.
      connection: {
        state: record.enabled ? ('connected' as const) : ('off' as const),
        error: null,
      },
    };
  };

  routes.get(
    '/supportWhatsapp',
    authenticate,
    authorization,
    requireSettings(WHATSAPP_SETTINGS, 'read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'Read the WhatsApp connection',
      operationId: 'getSupportWhatsapp',
      description:
        'The tokens are never answered. Requires `support.whatsapp` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: await appView(whatsapp()) }),
  );

  routes.get(
    '/supportWhatsapp/webhookSetup',
    authenticate,
    authorization,
    requireSettings(WHATSAPP_SETTINGS, 'update'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'Read what to paste into Meta’s dashboard',
      operationId: 'getSupportWhatsappWebhookSetup',
      description:
        'The webhook’s path and its verify token. Requires `support.whatsapp` `update`.',
      responses: {
        '200': dataResponse(WebhookSetup.nullable()),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const verifyToken = (await whatsapp().open())?.secrets.verifyToken;
      // The answer holds the secret in plain text: never kept by a browser or a shared cache.
      c.header('Cache-Control', 'private, no-store');
      return c.json({
        data: verifyToken
          ? {
              path: `${deps.publicBasePath().replace(/\/$/u, '')}${WEBHOOK_PATH}`,
              verifyToken,
            }
          : null,
      });
    },
  );

  routes.put(
    '/supportWhatsapp',
    authenticate,
    authorization,
    requireSettings(WHATSAPP_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Connect the WhatsApp number',
      operationId: 'setSupportWhatsapp',
      description:
        'Reads the number from Meta with the access token before saving. The app secret can only be proved by a delivery it signs. Requires `support.whatsapp` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'Meta refused the number or token (`WHATSAPP_CREDENTIALS_REFUSED`; `metadata.code` is the reason), could not be reached (`WHATSAPP_UNREACHABLE`), a token is missing, or the application has no master keys (`WHATSAPP_SECRETS_NOT_CONFIGURED`).',
        ),
      },
    }),
    apiValidator('json', AppInput),
    async (c) => {
      const input = c.req.valid('json');
      const support = whatsapp();
      const connections = deps.connections();
      if (!connections.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'WHATSAPP_SECRETS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message:
            'The application has no master keys to keep the tokens with.',
        });
      const id = support.connectionId;
      const existing = await support.record();
      for (const field of ['accessToken', 'appSecret'] as const)
        if (!input[field] && !existing)
          throw new ApiError({
            status: 'INVALID_ARGUMENT',
            reason: 'INVALID_INPUT',
            domain: SUPPORT_DOMAIN,
            message: 'Enter both the access token and the app secret.',
            fieldViolations: [{ field, description: 'Enter this.' }],
          });
      const saved = existing ? (await support.open())?.secrets : undefined;
      const accessToken = input.accessToken ?? saved?.accessToken ?? '';
      const appSecret = input.appSecret ?? saved?.appSecret ?? '';
      let standing: NumberStanding;
      try {
        standing = await deps
          .plugin()
          .inspect({ accessToken, appSecret }, input.phoneNumberId);
      } catch (error) {
        if (!(error instanceof ChannelError)) throw error;
        if (error.reason === 'network')
          throw new ApiError({
            status: 'FAILED_PRECONDITION',
            reason: 'WHATSAPP_UNREACHABLE',
            domain: SUPPORT_DOMAIN,
            message: 'Meta could not be reached from this server.',
          });
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'WHATSAPP_CREDENTIALS_REFUSED',
          domain: SUPPORT_DOMAIN,
          message: 'Meta refused this number or token.',
          metadata: { code: error.reason },
        });
      }
      // Tickets need someone to have created them: the channel's own account, made once per connection.
      if (!(await support.serviceUserId()))
        await support.setServiceUserId(
          (await accounts.createServiceAccount({ name: 'WhatsApp' })).id,
        );
      const values = {
        name: standing.displayName || existing?.name || 'WhatsApp',
        enabled: input.enabled,
        settings: {
          phoneNumberId: input.phoneNumberId,
          wabaId: input.wabaId || null,
        },
        secrets: {
          ...(input.accessToken ? { accessToken: input.accessToken } : {}),
          ...(input.appSecret ? { appSecret: input.appSecret } : {}),
          // The token Meta's subscription check must present, made here once.
          ...(saved?.verifyToken
            ? {}
            : { verifyToken: deps.plugin().newVerifyToken() }),
        },
      };
      if (existing) await connections.update(id, values);
      else
        await connections.create({
          id,
          platform: 'whatsapp',
          ...values,
          secrets: { ...values.secrets, accessToken, appSecret },
        });
      if (input.locale) await support.setLocale(input.locale);
      // The number as it was just read, kept as the connection's identity.
      await connections.test(id);
      // A first look at the templates; a failure shows beside them, and does not undo the save.
      await deps.plugin().syncTemplates(id);
      return c.json({ data: await appView(support) });
    },
  );

  routes.get(
    '/supportWhatsapp/templates',
    authenticate,
    authorization,
    requireSettings(WHATSAPP_SETTINGS, 'read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'List the message templates',
      operationId: 'listSupportWhatsappTemplates',
      description:
        'As last read from Meta, with why one cannot be sent from a ticket. A bounded list. Requires `support.whatsapp` `read`.',
      responses: {
        '200': dataResponse(z.array(TemplateView)),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const templates = await whatsapp().templates();
      return c.json({
        data: templates.map(
          ({ id, name, language, category, status, obstacle }) => ({
            id,
            name,
            language,
            category,
            status,
            obstacle,
          }),
        ),
        meta: { total: templates.length },
      });
    },
  );

  routes.post(
    '/supportWhatsapp/templates/sync',
    authenticate,
    authorization,
    requireSettings(WHATSAPP_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Read the templates from Meta now',
      operationId: 'syncSupportWhatsappTemplates',
      description:
        'Recorded as a `templates` run of the connection; they are also read hourly. Requires `support.whatsapp` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'Meta refused (`WHATSAPP_TEMPLATES_REFUSED`; `metadata.code` is the reason), or no business account is set (`WHATSAPP_WABA_NOT_SET`).',
        ),
      },
    }),
    async (c) => {
      const support = whatsapp();
      const record = await support.record();
      if (!str(record?.settings.wabaId))
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'WHATSAPP_WABA_NOT_SET',
          domain: SUPPORT_DOMAIN,
          message: 'Enter the WhatsApp business account ID first.',
        });
      const outcome = await deps.plugin().syncTemplates(support.connectionId);
      if (outcome?.state === 'failed')
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'WHATSAPP_TEMPLATES_REFUSED',
          domain: SUPPORT_DOMAIN,
          message: 'Meta would not give the templates.',
          metadata: { code: (outcome.error ?? 'SYNC_FAILED').slice(0, 64) },
        });
      return c.json({ data: await appView(support) });
    },
  );

  routes.delete(
    '/supportWhatsapp',
    authenticate,
    authorization,
    requireSettings(WHATSAPP_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Disconnect the WhatsApp number',
      operationId: 'deleteSupportWhatsapp',
      description:
        'Deletes the connection: the access token, the app secret, the number, the business account and its templates. The groups, their bindings and their tickets stay; nothing is received or sent until it is connected again, which asks for everything anew. Requires `support.whatsapp` `update`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => {
      const support = whatsapp();
      // Removing it drops its templates (`@nocobase/app-plugin-whatsapp`); support keeps its id for the next one.
      await support.remove();
      await support.setServiceUserId(null);
      return c.json({ data: await appView(support) });
    },
  );

  routes.route(
    '/',
    imGroupRoutes({
      ...deps,
      base: 'supportWhatsapp',
      operation: 'SupportWhatsapp',
      settings: WHATSAPP_SETTINGS,
      service: () => whatsapp().channel(),
      tag: tags[0],
    }),
  );

  return routes;
}
