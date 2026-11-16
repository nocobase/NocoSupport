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

import { supportTeamsToken } from '../../providers/support-teams.js';
import { teamsAppPackage } from '../../providers/support-teams/app-package.js';
import {
  TEAMS_UNREACHABLE,
  TeamsApiError,
} from '../../providers/support-teams/gateway.js';
import {
  TEAMS_APP_ID,
  type SupportTeamsService,
} from '../../providers/support-teams/service.js';
import { TEAMS_SETTINGS } from '../../support/resources.js';
import { toDate } from '../../support/ticket-rows.js';
import { imGroupRoutes } from './im-groups.js';
import {
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';

// Teams in settings, and the address Microsoft delivers to. The secret goes in here and never comes back out.

type Row = Record<string, unknown>;

const tags = ['Teams channel'];
const MESSAGING_PATH = '/webhooks/teams';
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/**
 * Where Microsoft delivers, at the application's root because it speaks the Bot Framework's protocol. It is public because
 * Microsoft presents no session: an activity is kept only when its token is the Bot Framework's, for this bot.
 */
export const teamsWebhookRoutes: AppRootRouteContribution<Application> =
  defineRootRoutes((app) => {
    const router = new Hono();
    router.post(
      MESSAGING_PATH,
      bodyLimit({
        maxSize: 1024 * 1024,
        onError: (c) => c.text('Payload Too Large', 413),
      }),
      async (c) => {
        const kept = await app.container
          .resolve(supportTeamsToken)
          .accept(
            c.req.header('authorization'),
            new Uint8Array(await c.req.raw.arrayBuffer()),
          );
        return kept ? c.text('OK', 200) : c.text('Unauthorized', 401);
      },
    );
    return router;
  });

const AppInput = z.strictObject({
  appId: z.string().trim().regex(GUID).meta({
    description: 'The Microsoft App ID of the Azure Bot.',
  }),
  appSecret: z.string().trim().min(1).max(1024).optional().meta({
    description:
      'A client secret of that app. Required the first time; left out, the saved one stays.',
  }),
  tenantId: z.string().trim().regex(GUID).meta({
    description:
      'Your Microsoft Entra tenant: where the bot signs in, and who counts as a colleague.',
  }),
  multiTenant: z.boolean().meta({
    description:
      'The bot was created as multi-tenant, which Azure no longer offers for new bots.',
  }),
  enabled: z.boolean(),
});
const AppView = z
  .strictObject({
    configured: z.boolean(),
    enabled: z.boolean(),
    appId: z.string().nullable(),
    tenantId: z.string().nullable(),
    multiTenant: z.boolean(),
    fileConsent: z.enum(['notGranted', 'consented', 'unavailable']).meta({
      description:
        'Tenant consent only. Channel site and RSC access must still be verified by a file operation.',
    }),
    lastActivityAt: z.string().nullable(),
    messagingPath: z.string().meta({
      description: 'To add to the deployment’s public origin.',
    }),
    packagePath: z.string().meta({
      description: 'Where the app package downloads from.',
    }),
    connection: z.object({
      state: z.enum(['off', 'connecting', 'connected', 'error']),
      error: z.string().nullable(),
    }),
  })
  .meta({ ref: 'SupportTeamsApp' });

export interface TeamsRouteDeps {
  database: DatabaseManager;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  accounts: UserAdministrationService;
  publicBasePath: () => string;
  publicOrigin: () => string | undefined;
  teams: () => SupportTeamsService;
}

export function teamsRoutes(deps: TeamsRouteDeps): Hono<SupportEnv> {
  const { database, authenticate, authorization, accounts, teams } = deps;
  const root = (): DatabaseConnection => database.connection();
  const routes = new Hono<SupportEnv>();

  const appView = async (app: Row | undefined) => ({
    fileConsent: await teams().fileConsent(app),
    configured: Boolean(app),
    enabled: Boolean(app?.enabled),
    appId: app ? str(app.appId) : null,
    tenantId: app ? str(app.tenantId) : null,
    multiTenant: Boolean(app?.multiTenant),
    lastActivityAt: toDate(app?.lastActivityAt)?.toISOString() ?? null,
    messagingPath: `${deps.publicBasePath().replace(/\/$/u, '')}${MESSAGING_PATH}`,
    packagePath: `${deps.publicBasePath().replace(/\/$/u, '')}/api/supportTeams/appPackage`,
    // Microsoft calls in, so there is no connection to report beyond whether it is on.
    connection: { state: app?.enabled ? 'connected' : 'off', error: null },
  });

  routes.get(
    '/supportTeams',
    authenticate,
    authorization,
    requireSettings(TEAMS_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'Read the Teams connection',
      operationId: 'getSupportTeams',
      description:
        'The secret is never answered. Requires `support.teams` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: await appView(await teams().app()) }),
  );

  routes.put(
    '/supportTeams',
    authenticate,
    authorization,
    requireSettings(TEAMS_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Connect the Teams bot',
      operationId: 'setSupportTeams',
      description:
        'Signs the bot in with Microsoft before saving. Requires `support.teams` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'Microsoft refused the sign-in (`TEAMS_CREDENTIALS_REFUSED`; `metadata.code` is its own code), could not be reached (`TEAMS_UNREACHABLE`), the secret is missing, or the application has no master keys (`TEAMS_SECRETS_NOT_CONFIGURED`).',
        ),
      },
    }),
    apiValidator('json', AppInput),
    async (c) => {
      const input = c.req.valid('json');
      const service = teams();
      if (!service.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'TEAMS_SECRETS_NOT_CONFIGURED',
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
          .gatewayFor({
            appId: input.appId,
            appSecret,
            tenantId: input.tenantId,
            multiTenant: input.multiTenant,
          })
          .signIn();
      } catch (error) {
        if (!(error instanceof TeamsApiError)) throw error;
        throw error.code === TEAMS_UNREACHABLE
          ? new ApiError({
              status: 'FAILED_PRECONDITION',
              reason: 'TEAMS_UNREACHABLE',
              domain: SUPPORT_DOMAIN,
              message: 'Microsoft could not be reached from this server.',
            })
          : new ApiError({
              status: 'INVALID_ARGUMENT',
              reason: 'TEAMS_CREDENTIALS_REFUSED',
              domain: SUPPORT_DOMAIN,
              message: 'Microsoft refused this sign-in.',
              metadata: { code: error.code },
            });
      }
      const now = new Date();
      // Tickets need someone to have created them: the channel's own account, made once.
      const serviceUserId = existing
        ? str(existing.serviceUserId)
        : (await accounts.createServiceAccount({ name: 'Teams' })).id;
      const values = {
        appId: input.appId,
        appSecret: service.seal(appSecret),
        tenantId: input.tenantId,
        multiTenant: input.multiTenant,
        enabled: input.enabled,
        serviceUserId,
        updatedAt: now,
      };
      if (existing)
        await root()
          .query.updateTable('supportTeamsApps')
          .set(values)
          .where('id', '=', TEAMS_APP_ID)
          .execute();
      else
        await root()
          .query.insertInto('supportTeamsApps')
          .values({ id: TEAMS_APP_ID, createdAt: now, ...values })
          .execute();
      return c.json({ data: await appView(await service.app()) });
    },
  );

  routes.get(
    '/supportTeams/appPackage',
    authenticate,
    authorization,
    requireSettings(TEAMS_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'Download the Teams app package',
      operationId: 'getSupportTeamsAppPackage',
      description:
        'The zip to upload to Teams so the bot can be added to a team. Requires `support.teams` `read`.',
      responses: {
        '200': {
          description: 'The package.',
          content: {
            'application/zip': {
              schema: { type: 'string', format: 'binary' },
            },
          },
        },
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const app = await teams().app();
      if (!app)
        throw new ApiError({
          status: 'NOT_FOUND',
          reason: 'TEAMS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message: 'Connect the bot first.',
        });
      const origin = deps.publicOrigin() ?? new URL(c.req.url).origin;
      return c.body(
        new Uint8Array(teamsAppPackage({ appId: str(app.appId), origin })),
        200,
        {
          'content-type': 'application/zip',
          'content-disposition': 'attachment; filename="support-teams-app.zip"',
        },
      );
    },
  );

  routes.delete(
    '/supportTeams',
    authenticate,
    authorization,
    requireSettings(TEAMS_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Disconnect the Teams bot',
      operationId: 'deleteSupportTeams',
      description:
        'Deletes the connection: the App ID, the secret and the tenant. The groups, their bindings and their tickets stay; nothing is received or sent until it is connected again, which asks for everything anew. Requires `support.teams` `update`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => {
      await root().transaction(async (connection) => {
        await connection.query
          .deleteFrom('supportTeamsApps')
          .where('id', '=', TEAMS_APP_ID)
          .execute();
      });
      return c.json({ data: await appView(undefined) });
    },
  );

  routes.route(
    '/',
    imGroupRoutes({
      ...deps,
      base: 'supportTeams',
      groupChats: true,
      operation: 'SupportTeams',
      settings: TEAMS_SETTINGS,
      service: teams,
      tag: tags[0],
    }),
  );

  return routes;
}
