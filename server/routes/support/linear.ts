import type { Application } from '@nocobase/app-server/application';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  type AppRootRouteContribution,
  dataResponse,
  defineRootRoutes,
  describeRoute,
} from '@nocobase/app-server/router';
import { Hono, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { ExternalApiError } from '../../providers/support-external/types.js';
import { supportLinearToken } from '../../providers/support-linear.js';
import {
  isLinearTeamKey,
  LINEAR_UNREACHABLE,
} from '../../providers/support-linear/gateway.js';
import {
  LINEAR_APP_ID,
  type SupportLinearService,
} from '../../providers/support-linear/service.js';
import { LINEAR_SETTINGS } from '../../support/resources.js';
import { externalApiError } from './task-external.js';
import {
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';

// Linear in settings, and its webhook. The API key and the webhook's signing secret go in here; Linear makes the secret
// when the webhook is added there, so it is pasted here rather than read back.

type Row = Record<string, unknown>;

const tags = ['Linear tasks'];
const WEBHOOK_PATH = '/webhooks/linear';

/** Signed with the secret Linear made for the webhook; public because Linear has no session. */
export const linearWebhookRoutes: AppRootRouteContribution<Application> =
  defineRootRoutes((app) => {
    const router = new Hono();
    router.post(
      WEBHOOK_PATH,
      bodyLimit({
        maxSize: 5 * 1024 * 1024,
        onError: (c) => c.text('Payload Too Large', 413),
      }),
      async (c) => {
        const body = new Uint8Array(await c.req.raw.arrayBuffer());
        const kept = await app.container
          .resolve(supportLinearToken)
          .accept(body, c.req.header('linear-signature'));
        return kept ? c.text('OK', 200) : c.text('Unauthorized', 401);
      },
    );
    return router;
  });

const Team = z.string().trim().max(32).refine(isLinearTeamKey, {
  message: 'Write the team’s key, such as ENG.',
});

const AppInput = z.strictObject({
  token: z.string().trim().min(1).max(1024).optional().meta({
    description:
      'The API key. Required the first time; left out, the saved one stays.',
  }),
  defaultRepo: Team.nullable().meta({
    description:
      'The key of the team a new issue goes to unless the person says otherwise.',
  }),
  webhookSecret: z.string().trim().min(1).max(1024).optional().meta({
    description:
      'The signing secret Linear shows for the webhook. Left out, the saved one stays.',
  }),
});

const AppView = z
  .strictObject({
    configured: z.boolean(),
    enabled: z.boolean(),
    login: z.string().nullable(),
    defaultRepo: z.string().nullable(),
    lastWebhookAt: z.string().nullable(),
    lastSyncAt: z.string().nullable(),
    lastError: z.string().nullable(),
    webhookSigned: z.boolean().meta({
      description:
        'Whether Linear’s signing secret is saved, without which no delivery is taken.',
    }),
    demo: z.boolean().meta({
      description:
        'The demo dataset’s connection: it plays Linear with a made-up team and never reaches it.',
    }),
  })
  .meta({ ref: 'SupportLinearApp' });

const RepositoriesInput = z.strictObject({
  token: z.string().trim().min(1).max(1024).optional().meta({
    description: 'A key not saved yet; left out, the saved one.',
  }),
});

const TeamView = z
  .strictObject({
    fullName: z.string(),
    name: z.string().optional(),
    private: z.boolean(),
  })
  .meta({ ref: 'SupportLinearTeam' });

const isoOf = (value: unknown): string | null =>
  value ? new Date(value as string).toISOString() : null;

function appView(service: SupportLinearService, app: Row | undefined) {
  let signed: boolean;
  try {
    signed = Boolean(app && service.open(str(app.webhookSecret)));
  } catch {
    signed = false;
  }
  return {
    configured: Boolean(app),
    enabled: Boolean(app?.enabled),
    login: app?.login ? str(app.login) : null,
    defaultRepo: app?.defaultRepo ? str(app.defaultRepo) : null,
    lastWebhookAt: isoOf(app?.lastWebhookAt),
    lastSyncAt: isoOf(app?.lastSyncAt),
    lastError: app?.lastError ? str(app.lastError) : null,
    webhookSigned: signed,
    demo: Boolean(app) && service.isDemoApp(app!),
  };
}

export interface LinearRouteDeps {
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  publicBasePath: () => string;
  linear: () => SupportLinearService;
}

export function linearRoutes(deps: LinearRouteDeps): Hono<SupportEnv> {
  const { authenticate, authorization, publicBasePath, linear } = deps;
  const routes = new Hono<SupportEnv>();

  routes.get(
    '/supportLinear',
    authenticate,
    authorization,
    requireSettings(LINEAR_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'Read the Linear connection',
      operationId: 'getSupportLinear',
      description:
        'The key and the signing secret are never answered. Requires `support.linear` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => {
      const service = linear();
      return c.json({ data: appView(service, await service.app()) });
    },
  );

  routes.get(
    '/supportLinear/webhookSetup',
    authenticate,
    authorization,
    requireSettings(LINEAR_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Read where Linear’s webhook goes',
      operationId: 'getSupportLinearWebhookSetup',
      description: 'Requires `support.linear` `update`.',
      responses: {
        '200': dataResponse(
          z
            .strictObject({
              path: z.string().meta({
                description: 'To add to the deployment’s public origin.',
              }),
            })
            .nullable(),
        ),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const app = await linear().app();
      return c.json({
        data: app ? { path: `${publicBasePath()}${WEBHOOK_PATH}` } : null,
      });
    },
  );

  const teamRefusal = (message: string): ApiError =>
    new ApiError({
      status: 'INVALID_ARGUMENT',
      reason: 'LINEAR_TEAM_NOT_FOUND',
      domain: SUPPORT_DOMAIN,
      message,
      fieldViolations: [{ field: 'defaultRepo', description: message }],
    });

  routes.put(
    '/supportLinear',
    authenticate,
    authorization,
    requireSettings(LINEAR_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Connect Linear',
      operationId: 'setSupportLinear',
      description:
        'Checks the key and the default team with Linear before saving them; the team is kept as Linear writes its key. Requires `support.linear` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'Linear refused the key (`LINEAR_CREDENTIALS_REFUSED`), has no such team the key can reach (`LINEAR_TEAM_NOT_FOUND`), the application has no master keys (`LINEAR_SECRETS_NOT_CONFIGURED`), or Linear could not be reached (`LINEAR_UNREACHABLE`).',
        ),
      },
    }),
    apiValidator('json', AppInput),
    async (c) => {
      const input = c.req.valid('json');
      const service = linear();
      if (!service.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'LINEAR_SECRETS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message: 'The application has no master keys to keep the key with.',
        });
      const existing = await service.app();
      if (!input.token && !existing)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'INVALID_INPUT',
          domain: SUPPORT_DOMAIN,
          message: 'Enter the API key.',
          fieldViolations: [{ field: 'token', description: 'Enter this key.' }],
        });
      const token = input.token ?? service.open(str(existing?.token));
      let login: string;
      try {
        ({ login } = await service.gatewayFor(token).viewer());
      } catch (error) {
        if (
          error instanceof ExternalApiError &&
          error.code !== LINEAR_UNREACHABLE
        )
          throw new ApiError({
            status: 'INVALID_ARGUMENT',
            reason: 'LINEAR_CREDENTIALS_REFUSED',
            domain: SUPPORT_DOMAIN,
            message: 'Linear refused this key.',
            metadata: { code: error.code, field: 'token' },
          });
        throw externalApiError(error);
      }
      // The default team has to be one the key reaches; it is kept as Linear writes its key.
      let defaultRepo = input.defaultRepo ?? null;
      if (defaultRepo) {
        try {
          defaultRepo = (
            await service.gatewayFor(token).repository(defaultRepo)
          ).fullName;
        } catch (error) {
          if (
            error instanceof ExternalApiError &&
            error.code !== LINEAR_UNREACHABLE
          )
            throw teamRefusal(
              'Linear has no such team that this key can reach.',
            );
          throw externalApiError(error);
        }
      }
      const now = new Date();
      const values = {
        token: service.seal(token),
        login,
        defaultRepo,
        enabled: true,
        lastError: null,
        updatedAt: now,
        ...(input.webhookSecret
          ? { webhookSecret: service.seal(input.webhookSecret) }
          : {}),
      };
      await service.save(
        existing
          ? values
          : {
              // No signing secret yet: no delivery is taken until Linear's is pasted.
              webhookSecret: service.seal(''),
              ...values,
              id: LINEAR_APP_ID,
              createdAt: now,
            },
        Boolean(existing),
      );
      return c.json({ data: appView(service, await service.app()) });
    },
  );

  // A POST so that a key not saved yet goes in the body, never in a URL.
  routes.post(
    '/supportLinear/repositories',
    authenticate,
    authorization,
    requireSettings(LINEAR_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'List the teams a key can reach',
      operationId: 'listSupportLinearTeams',
      description:
        'To pick the default team from while the connection is set up: with the key typed, before it is saved, or the saved one. Empty when there is neither, or Linear refuses the key. Requires `support.linear` `update`.',
      responses: {
        '200': dataResponse(TeamView.array(), 'The teams, by name.'),
        ...apiErrorResponses,
      },
    }),
    apiValidator('json', RepositoriesInput),
    async (c) => {
      const { token: typed } = c.req.valid('json');
      const service = linear();
      const saved = typed ? undefined : await service.app();
      if (!typed && !saved) return c.json({ data: [] });
      try {
        const token = typed ?? service.open(str(saved?.token));
        return c.json({ data: await service.repositoriesFor(token) });
      } catch (error) {
        // A key Linear refuses is told on saving; here it only offers nothing.
        if (error instanceof ExternalApiError) return c.json({ data: [] });
        throw error;
      }
    },
  );

  routes.delete(
    '/supportLinear',
    authenticate,
    authorization,
    requireSettings(LINEAR_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Disconnect Linear',
      operationId: 'deleteSupportLinear',
      description:
        'Deletes the saved key, the account it belongs to and the webhook’s signing secret. Tasks following an issue keep what they last read. Requires `support.linear` `update`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => {
      const service = linear();
      await service.disconnect();
      return c.json({ data: appView(service, undefined) });
    },
  );

  return routes;
}
