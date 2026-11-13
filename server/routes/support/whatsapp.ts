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

import { supportWhatsappToken } from '../../providers/support-whatsapp.js';
import { ChannelError } from '../../providers/support-whatsapp/channel.js';
import {
  WHATSAPP_APP_ID,
  type SupportWhatsappService,
} from '../../providers/support-whatsapp/service.js';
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
// whoever may change the settings needs in order to paste it into Meta's dashboard.

type Row = Record<string, unknown>;

const tags = ['WhatsApp channel'];
const WEBHOOK_PATH = '/webhooks/whatsapp';

/**
 * Meta's webhook, at the application's root because it answers in Meta's protocol. It is public because Meta presents no
 * session: a GET is the subscription check, answered with the challenge only for the verify token made here; a POST is kept
 * only when its signature is the app secret's HMAC of the raw body.
 */
export const whatsappWebhookRoutes: AppRootRouteContribution<Application> =
  defineRootRoutes((app) => {
    const router = new Hono();
    const whatsapp = () => app.container.resolve(supportWhatsappToken);
    router.get(WEBHOOK_PATH, async (c) => {
      const ok = await whatsapp().challenge(
        c.req.query('hub.mode'),
        c.req.query('hub.verify_token'),
      );
      if (!ok) return c.text('Forbidden', 403);
      return c.text(c.req.query('hub.challenge') ?? '', 200);
    });
    router.post(
      WEBHOOK_PATH,
      // A delivery is a few kilobytes; Meta never sends media inline.
      bodyLimit({
        maxSize: 3 * 1024 * 1024,
        onError: (c) => c.text('Payload Too Large', 413),
      }),
      async (c) => {
        const body = new Uint8Array(await c.req.raw.arrayBuffer());
        const kept = await whatsapp().accept(
          body,
          c.req.header('x-hub-signature-256'),
        );
        return kept ? c.text('OK', 200) : c.text('Unauthorized', 401);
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
  whatsapp: () => SupportWhatsappService;
}

export function whatsappRoutes(deps: WhatsappRouteDeps): Hono<SupportEnv> {
  const { database, authenticate, authorization, accounts, whatsapp } = deps;
  const root = (): DatabaseConnection => database.connection();
  const routes = new Hono<SupportEnv>();

  const appView = (app: Row | undefined) => ({
    configured: Boolean(app),
    phoneNumberId: app ? str(app.phoneNumberId) : null,
    wabaId: app?.wabaId ? str(app.wabaId) : null,
    templatesSyncedAt: toDate(app?.templatesSyncedAt)?.toISOString() ?? null,
    templatesSyncError: app?.templatesSyncError
      ? str(app.templatesSyncError)
      : null,
    displayPhone: app?.displayPhone ? str(app.displayPhone) : null,
    displayName: app?.displayName ? str(app.displayName) : null,
    locale: app?.locale === 'zh-CN' ? 'zh-CN' : 'en-US',
    enabled: Boolean(app?.enabled),
    lastWebhookAt: toDate(app?.lastWebhookAt)?.toISOString() ?? null,
    // Meta calls in, so there is no connection to report beyond whether it is on.
    connection: {
      state: app?.enabled ? 'connected' : 'off',
      error: null,
    },
  });

  routes.get(
    '/supportWhatsapp',
    authenticate,
    authorization,
    requireSettings(WHATSAPP_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'Read the WhatsApp connection',
      operationId: 'getSupportWhatsapp',
      description:
        'The tokens are never answered. Requires `support.whatsapp` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: appView(await whatsapp().app()) }),
  );

  routes.get(
    '/supportWhatsapp/webhookSetup',
    authenticate,
    authorization,
    requireSettings(WHATSAPP_SETTINGS, 'update'),
    describeRoute({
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
      const app = await whatsapp().app();
      return c.json({
        data: app
          ? {
              path: `${deps.publicBasePath().replace(/\/$/u, '')}${WEBHOOK_PATH}`,
              verifyToken: whatsapp().open(str(app.verifyToken)),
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
      const service = whatsapp();
      if (!service.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'WHATSAPP_SECRETS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message:
            'The application has no master keys to keep the tokens with.',
        });
      const existing = await service.app();
      for (const field of ['accessToken', 'appSecret'] as const)
        if (!input[field] && !existing)
          throw new ApiError({
            status: 'INVALID_ARGUMENT',
            reason: 'INVALID_INPUT',
            domain: SUPPORT_DOMAIN,
            message: 'Enter both the access token and the app secret.',
            fieldViolations: [{ field, description: 'Enter this.' }],
          });
      const accessToken =
        input.accessToken ?? service.open(str(existing?.accessToken));
      const appSecret =
        input.appSecret ?? service.open(str(existing?.appSecret));
      let standing: Awaited<
        ReturnType<ReturnType<typeof service.channelFor>['standing']>
      >;
      try {
        standing = await service
          .channelFor({ accessToken, appSecret })
          .standing(input.phoneNumberId);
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
      const now = new Date();
      const values = {
        phoneNumberId: input.phoneNumberId,
        wabaId: input.wabaId || null,
        accessToken: service.seal(accessToken),
        appSecret: service.seal(appSecret),
        enabled: input.enabled,
        ...(input.locale ? { locale: input.locale } : {}),
        displayPhone: standing.displayPhone ?? null,
        displayName: standing.displayName ?? null,
        updatedAt: now,
      };
      if (existing)
        await root()
          .query.updateTable('supportWhatsappApps')
          .set(values)
          .where('id', '=', WHATSAPP_APP_ID)
          .execute();
      else {
        // Tickets need someone to have created them: the channel's own account, made once.
        const account = await accounts.createServiceAccount({
          name: 'WhatsApp',
        });
        await root()
          .query.insertInto('supportWhatsappApps')
          .values({
            id: WHATSAPP_APP_ID,
            verifyToken: service.seal(service.newVerifyToken()),
            serviceUserId: account.id,
            createdAt: now,
            ...values,
          })
          .execute();
      }
      // A first look at the templates; a failure shows beside them, and does not undo the save.
      await service.syncTemplatesQuietly();
      return c.json({ data: appView(await service.app()) });
    },
  );

  routes.get(
    '/supportWhatsapp/templates',
    authenticate,
    authorization,
    requireSettings(WHATSAPP_SETTINGS, 'read'),
    describeRoute({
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
        'They are also read hourly. Requires `support.whatsapp` `update`.',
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
      const service = whatsapp();
      const app = await service.app();
      if (!app?.wabaId)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'WHATSAPP_WABA_NOT_SET',
          domain: SUPPORT_DOMAIN,
          message: 'Enter the WhatsApp business account ID first.',
        });
      try {
        await service.syncTemplates();
      } catch (error) {
        if (!(error instanceof ChannelError)) throw error;
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'WHATSAPP_TEMPLATES_REFUSED',
          domain: SUPPORT_DOMAIN,
          message: 'Meta would not give the templates.',
          metadata: { code: error.reason },
        });
      }
      return c.json({ data: appView(await service.app()) });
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
      await root().transaction(async (connection) => {
        await connection.query
          .deleteFrom('supportWhatsappTemplates')
          .allowAllRows()
          .execute();
        await connection.query
          .deleteFrom('supportWhatsappApps')
          .where('id', '=', WHATSAPP_APP_ID)
          .execute();
      });
      return c.json({ data: appView(undefined) });
    },
  );

  routes.route(
    '/',
    imGroupRoutes({
      ...deps,
      base: 'supportWhatsapp',
      operation: 'SupportWhatsapp',
      settings: WHATSAPP_SETTINGS,
      service: whatsapp,
      tag: tags[0],
    }),
  );

  return routes;
}
