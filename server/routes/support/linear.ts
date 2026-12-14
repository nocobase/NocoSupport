import {
  LINEAR_UNREACHABLE,
  LinearApiError,
  type LinearService,
} from '@nocobase/app-plugin-linear/server';
import type { Application } from '@nocobase/app-server/application';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  type AppRootRouteContribution,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import {
  type SupportLinear,
  supportLinearToken,
} from '../../providers/support-linear.js';
import { LINEAR_SETTINGS } from '../../support/resources.js';
import { externalApiError } from './task-external.js';
import { requireSettings, SUPPORT_DOMAIN, type SupportEnv } from './shared.js';
import {
  requireSealing,
  saveTrackerConnection,
  trackerView,
  trackerWebhookRoutes,
} from './tracker-settings.js';

// Linear in settings, and its webhook. The connection is support's row of `connections` (`@nocobase/app-plugin-linear`);
// the API key and the webhook's signing secret go in here. Linear makes the secret when the webhook is added there, so
// it is pasted here rather than read back.

const tags = ['Linear tasks'];
const WEBHOOK_PATH = '/webhooks/linear';

/** Where Linear delivers, as its webhook already says; handed to support's connection, whose plugin checks the signature. */
export const linearWebhookRoutes: AppRootRouteContribution<Application> =
  trackerWebhookRoutes(
    WEBHOOK_PATH,
    (app) => app.container.resolve(supportLinearToken),
    5 * 1024 * 1024,
  );

const AppInput = z.strictObject({
  token: z.string().trim().min(1).max(1024).optional().meta({
    description:
      'The API key. Required the first time; left out, the saved one stays.',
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

async function appView(linear: SupportLinear) {
  const { record: _record, ...view } = await trackerView(linear);
  return {
    ...view,
    webhookSigned: Boolean((await linear.open())?.secrets.webhookSecret),
  };
}

export interface LinearRouteDeps {
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  publicBasePath: () => string;
  linear: () => SupportLinear;
  plugin: () => LinearService;
}

export function linearRoutes(deps: LinearRouteDeps): Hono<SupportEnv> {
  const { authenticate, authorization, publicBasePath, linear, plugin } = deps;
  const routes = new Hono<SupportEnv>();
  const gateway = (token: string) =>
    plugin().gatewayFor({ connectionId: linear().connectionId, token });

  routes.get(
    '/supportLinear',
    authenticate,
    authorization,
    requireSettings(LINEAR_SETTINGS, 'read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'Read the Linear connection',
      operationId: 'getSupportLinear',
      description:
        'The key and the signing secret are never answered. Requires `support.linear` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: await appView(linear()) }),
  );

  routes.get(
    '/supportLinear/webhookSetup',
    authenticate,
    authorization,
    requireSettings(LINEAR_SETTINGS, 'update'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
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
      const record = await linear().record();
      return c.json({
        data: record ? { path: `${publicBasePath()}${WEBHOOK_PATH}` } : null,
      });
    },
  );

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
        'Checks the key with Linear before saving it. Requires `support.linear` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'Linear refused the key (`LINEAR_CREDENTIALS_REFUSED`), the application has no master keys (`LINEAR_SECRETS_NOT_CONFIGURED`), or Linear could not be reached (`LINEAR_UNREACHABLE`).',
        ),
      },
    }),
    apiValidator('json', AppInput),
    async (c) => {
      const input = c.req.valid('json');
      const service = linear();
      requireSealing(service, 'key');
      const saved = (await service.record()) ? await service.open() : undefined;
      if (!input.token && !saved?.secrets.token)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'INVALID_INPUT',
          domain: SUPPORT_DOMAIN,
          message: 'Enter the API key.',
          fieldViolations: [{ field: 'token', description: 'Enter this key.' }],
        });
      const token = input.token ?? saved?.secrets.token ?? '';
      try {
        await gateway(token).viewer();
      } catch (error) {
        if (
          error instanceof LinearApiError &&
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
      // No signing secret yet: no delivery is taken until Linear's is pasted.
      await saveTrackerConnection(service, {
        settings: {},
        secrets: {
          token,
          ...(input.webhookSecret
            ? { webhookSecret: input.webhookSecret }
            : {}),
        },
      });
      return c.json({ data: await appView(service) });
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
      return c.json({ data: await appView(service) });
    },
  );

  return routes;
}
