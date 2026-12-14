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
import {
  connectionsToken,
  isConnectionsError,
  type ConnectionRecord,
  type ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  TEAMS_UNREACHABLE,
  TeamsApiError,
  teamsToken,
  type TeamsService,
} from '@nocobase/app-plugin-teams/server';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import {
  supportTeamsToken,
  type SupportTeams,
} from '../../providers/support-teams.js';
import { TEAMS_SETTINGS } from '../../support/resources.js';
import { imGroupRoutes } from './im-groups.js';
import {
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';

// Teams in settings, and the address Microsoft delivers to. The secret goes in here and never comes back out. The
// connection is support's row of `connections` (`@nocobase/app-plugin-teams`), so the same connection shows on System
// settings › Connections › All connections too; the service account stays support's.

const tags = ['Teams channel'];
const MESSAGING_PATH = '/webhooks/teams';
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/**
 * Where Microsoft delivers, at the application's root because it speaks the Bot Framework's protocol, and where every
 * Azure Bot already points: kept as it was when Teams became a connection. It is public because Microsoft presents no
 * session. It hands the request to support's connection as `POST /api/connections/{id}/webhook` would: the plugin keeps
 * it only when its token is the Bot Framework's, for this bot and the activity's service address, stores it in the
 * connection's inbox and answers at once; the inbox hands it to the channel. A disabled connection's activity is still
 * proved and answered, and kept nowhere.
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
        const support = app.container.resolve(supportTeamsToken);
        const connections = app.container.resolve(connectionsToken);
        const body = await c.req.text();
        try {
          await connections.receive(support.connectionId, {
            headers: c.req.header(),
            body,
            url: c.req.url,
          });
          return c.text('OK', 200);
        } catch (error) {
          if (isConnectionsError(error, 'WEBHOOK_REFUSED'))
            return c.text('Unauthorized', 401);
          if (!isConnectionsError(error, 'CONNECTION_NOT_FOUND')) throw error;
        }
        // Not connected, or turned off: an activity Microsoft proves is answered, so it does not keep retrying.
        const proved =
          Boolean(await support.record()) &&
          (await app.container
            .resolve(teamsToken)
            .verify(support.connectionId, {
              authorization: c.req.header('authorization'),
              body,
            }));
        return proved ? c.text('OK', 200) : c.text('Unauthorized', 401);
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
  teams: () => SupportTeams;
  plugin: () => TeamsService;
  connections: () => ConnectionsService;
}

export function teamsRoutes(deps: TeamsRouteDeps): Hono<SupportEnv> {
  const { authenticate, authorization, accounts, teams } = deps;
  const routes = new Hono<SupportEnv>();

  const appView = async (record: ConnectionRecord | undefined) => ({
    fileConsent: record
      ? await deps.plugin().fileConsent(record.id)
      : ('notGranted' as const),
    configured: Boolean(record),
    enabled: Boolean(record?.enabled),
    appId: record ? str(record.settings.appId) : null,
    tenantId: record ? str(record.settings.tenantId) : null,
    multiTenant: record?.settings.multiTenant === true,
    lastActivityAt: record
      ? ((await teams().lastActivityAt())?.toISOString() ?? null)
      : null,
    messagingPath: `${deps.publicBasePath().replace(/\/$/u, '')}${MESSAGING_PATH}`,
    packagePath: `${deps.publicBasePath().replace(/\/$/u, '')}/api/supportTeams/appPackage`,
    // Microsoft calls in, so there is no connection to report beyond whether it is on.
    connection: {
      state: record?.enabled ? ('connected' as const) : ('off' as const),
      error: null,
    },
  });

  routes.get(
    '/supportTeams',
    authenticate,
    authorization,
    requireSettings(TEAMS_SETTINGS, 'read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'Read the Teams connection',
      operationId: 'getSupportTeams',
      description:
        'The secret is never answered. Requires `support.teams` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: await appView(await teams().record()) }),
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
      const support = teams();
      const connections = deps.connections();
      if (!connections.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'TEAMS_SECRETS_NOT_CONFIGURED',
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
      const appSecret =
        input.appSecret ??
        (await connections.open(id))?.secrets.appSecret ??
        '';
      try {
        await deps.plugin().inspect({
          appId: input.appId,
          appSecret,
          tenantId: input.tenantId,
          multiTenant: input.multiTenant,
        });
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
      // Tickets need someone to have created them: the channel's own account, made once per connection.
      if (!(await support.serviceUserId()))
        await support.setServiceUserId(
          (await accounts.createServiceAccount({ name: 'Teams' })).id,
        );
      const values = {
        name: existing?.name ?? 'Microsoft Teams',
        enabled: input.enabled,
        settings: {
          appId: input.appId,
          tenantId: input.tenantId,
          multiTenant: input.multiTenant,
        },
        ...(input.appSecret ? { secrets: { appSecret: input.appSecret } } : {}),
      };
      if (existing) await connections.update(id, values);
      else
        await connections.create({
          id,
          platform: 'teams',
          ...values,
          secrets: { appSecret },
        });
      // The bot as it was just checked: its identity and file consent on the Connections page.
      await connections.test(id);
      return c.json({ data: await appView(await support.record()) });
    },
  );

  routes.get(
    '/supportTeams/appPackage',
    authenticate,
    authorization,
    requireSettings(TEAMS_SETTINGS, 'read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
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
      const record = await teams().record();
      if (!record)
        throw new ApiError({
          status: 'NOT_FOUND',
          reason: 'TEAMS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message: 'Connect the bot first.',
        });
      const origin = deps.publicOrigin() ?? new URL(c.req.url).origin;
      return c.body(
        new Uint8Array(
          deps.plugin().appPackage({
            appId: str(record.settings.appId),
            origin,
          }),
        ),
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
      const support = teams();
      // Support keeps its id for the next connection, and the inbox's events go with the connection.
      await support.remove();
      await support.setServiceUserId(null);
      return c.json({ data: await appView(undefined) });
    },
  );

  routes.route(
    '/',
    imGroupRoutes({
      ...deps,
      base: 'supportTeams',
      operation: 'SupportTeams',
      settings: TEAMS_SETTINGS,
      service: () => teams().channel(),
      tag: tags[0],
    }),
  );

  return routes;
}
