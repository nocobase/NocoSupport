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
import { supportJiraToken } from '../../providers/support-jira.js';
import {
  isJiraProjectKey,
  JIRA_UNREACHABLE,
  jiraCredentialText,
  normalizeSite,
  parseJiraCredential,
} from '../../providers/support-jira/gateway.js';
import {
  JIRA_APP_ID,
  type SupportJiraService,
} from '../../providers/support-jira/service.js';
import { JIRA_SETTINGS } from '../../support/resources.js';
import { externalApiError } from './task-external.js';
import {
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';

// Jira in settings, and its webhook. The site, an account's email and its API token go in here, sealed as one
// credential; only someone who may change the connection reads the webhook's secret back, as Jira needs it pasted once.

type Row = Record<string, unknown>;

const tags = ['Jira tasks'];
const WEBHOOK_PATH = '/webhooks/jira';

/** Signed with the secret this connection made; public because Jira has no session. */
export const jiraWebhookRoutes: AppRootRouteContribution<Application> =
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
          .resolve(supportJiraToken)
          .accept(body, c.req.header('x-hub-signature'));
        return kept ? c.text('OK', 200) : c.text('Unauthorized', 401);
      },
    );
    return router;
  });

const Site = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine(
    (value) => {
      try {
        return Boolean(new URL(normalizeSite(value)).hostname);
      } catch {
        return false;
      }
    },
    { message: 'Write the site, such as acme.atlassian.net.' },
  );

const Project = z.string().trim().max(32).refine(isJiraProjectKey, {
  message: 'Write the project’s key, such as SUP.',
});

const AppInput = z.strictObject({
  site: Site.optional().meta({
    description:
      'The Jira Cloud site, such as `acme.atlassian.net`. Required the first time; left out, the saved one stays.',
  }),
  email: z.string().trim().min(3).max(255).optional().meta({
    description:
      'The email of the account the API token is. Required the first time; left out, the saved one stays.',
  }),
  token: z.string().trim().min(1).max(1024).optional().meta({
    description:
      'The API token. Required the first time; left out, the saved one stays.',
  }),
  defaultRepo: Project.nullable().meta({
    description:
      'The key of the project a new issue goes to unless the person says otherwise.',
  }),
});

const AppView = z
  .strictObject({
    configured: z.boolean(),
    enabled: z.boolean(),
    site: z.string().nullable(),
    login: z.string().nullable(),
    defaultRepo: z.string().nullable(),
    lastWebhookAt: z.string().nullable(),
    lastSyncAt: z.string().nullable(),
    lastError: z.string().nullable(),
    demo: z.boolean().meta({
      description:
        'The demo dataset’s connection: it plays Jira with a made-up project and never reaches it.',
    }),
  })
  .meta({ ref: 'SupportJiraApp' });

const RepositoriesInput = z.strictObject({
  site: Site.optional(),
  email: z.string().trim().min(3).max(255).optional(),
  token: z.string().trim().min(1).max(1024).optional().meta({
    description:
      'A token not saved yet, with the site and email it goes with (the saved ones where left out); left out, the saved credential.',
  }),
});

const ProjectView = z
  .strictObject({
    fullName: z.string(),
    name: z.string().optional(),
    private: z.boolean(),
  })
  .meta({ ref: 'SupportJiraProject' });

const WebhookSetup = z
  .strictObject({
    path: z.string().meta({
      description: 'To add to the deployment’s public origin.',
    }),
    secret: z.string(),
  })
  .meta({ ref: 'SupportJiraWebhookSetup' });

const isoOf = (value: unknown): string | null =>
  value ? new Date(value as string).toISOString() : null;

function appView(service: SupportJiraService, app: Row | undefined) {
  return {
    configured: Boolean(app),
    enabled: Boolean(app?.enabled),
    site: app?.site ? str(app.site) : null,
    login: app?.login ? str(app.login) : null,
    defaultRepo: app?.defaultRepo ? str(app.defaultRepo) : null,
    lastWebhookAt: isoOf(app?.lastWebhookAt),
    lastSyncAt: isoOf(app?.lastSyncAt),
    lastError: app?.lastError ? str(app.lastError) : null,
    demo: Boolean(app) && service.isDemoApp(app!),
  };
}

/** The saved credential's parts, for what a request leaves out; nothing for the demo's or none. */
function savedCredential(service: SupportJiraService, app: Row | undefined) {
  if (!app) return null;
  try {
    return parseJiraCredential(service.open(str(app.token)));
  } catch {
    return null;
  }
}

export interface JiraRouteDeps {
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  publicBasePath: () => string;
  jira: () => SupportJiraService;
}

export function jiraRoutes(deps: JiraRouteDeps): Hono<SupportEnv> {
  const { authenticate, authorization, publicBasePath, jira } = deps;
  const routes = new Hono<SupportEnv>();

  routes.get(
    '/supportJira',
    authenticate,
    authorization,
    requireSettings(JIRA_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'Read the Jira connection',
      operationId: 'getSupportJira',
      description:
        'The API token is never answered. Requires `support.jira` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => {
      const service = jira();
      return c.json({ data: appView(service, await service.app()) });
    },
  );

  routes.get(
    '/supportJira/webhookSetup',
    authenticate,
    authorization,
    requireSettings(JIRA_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Read what Jira’s webhook needs',
      operationId: 'getSupportJiraWebhookSetup',
      description: 'Requires `support.jira` `update`.',
      responses: {
        '200': dataResponse(WebhookSetup.nullable()),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const service = jira();
      const app = await service.app();
      return c.json({
        data: app
          ? {
              path: `${publicBasePath()}${WEBHOOK_PATH}`,
              secret: service.open(str(app.webhookSecret)),
            }
          : null,
      });
    },
  );

  const projectRefusal = (message: string): ApiError =>
    new ApiError({
      status: 'INVALID_ARGUMENT',
      reason: 'JIRA_PROJECT_NOT_FOUND',
      domain: SUPPORT_DOMAIN,
      message,
      fieldViolations: [{ field: 'defaultRepo', description: message }],
    });

  routes.put(
    '/supportJira',
    authenticate,
    authorization,
    requireSettings(JIRA_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Connect Jira',
      operationId: 'setSupportJira',
      description:
        'Checks the credential and the default project with Jira before saving them; the project is kept as Jira writes its key. Requires `support.jira` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'Jira refused the credential (`JIRA_CREDENTIALS_REFUSED`), has no such project the account can see (`JIRA_PROJECT_NOT_FOUND`), the application has no master keys (`JIRA_SECRETS_NOT_CONFIGURED`), or Jira could not be reached (`JIRA_UNREACHABLE`).',
        ),
      },
    }),
    apiValidator('json', AppInput),
    async (c) => {
      const input = c.req.valid('json');
      const service = jira();
      if (!service.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'JIRA_SECRETS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message: 'The application has no master keys to keep the token with.',
        });
      const existing = await service.app();
      const demo = Boolean(existing) && service.isDemoApp(existing!);
      // What is left out is the saved credential's, unless that is the demo's, which has none to give.
      const saved = demo ? null : savedCredential(service, existing);
      const site = input.site ?? saved?.site;
      const email = input.email ?? saved?.email;
      const token = input.token ?? saved?.token;
      const keepDemo = demo && !input.token;
      if (!keepDemo && (!site || !email || !token))
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'INVALID_INPUT',
          domain: SUPPORT_DOMAIN,
          message: 'Enter the site, the email and the API token.',
          fieldViolations: [
            ...(site
              ? []
              : [{ field: 'site', description: 'Enter the site.' }]),
            ...(email
              ? []
              : [{ field: 'email', description: 'Enter the email.' }]),
            ...(token
              ? []
              : [{ field: 'token', description: 'Enter the API token.' }]),
          ],
        });
      const credential = keepDemo
        ? service.open(str(existing!.token))
        : jiraCredentialText({ site: site!, email: email!, token: token! });
      let login: string;
      try {
        ({ login } = await service.gatewayFor(credential).viewer());
      } catch (error) {
        if (
          error instanceof ExternalApiError &&
          error.code !== JIRA_UNREACHABLE
        )
          throw new ApiError({
            status: 'INVALID_ARGUMENT',
            reason: 'JIRA_CREDENTIALS_REFUSED',
            domain: SUPPORT_DOMAIN,
            message: 'Jira refused this site, email and API token.',
            metadata: { code: error.code, field: 'token' },
          });
        throw externalApiError(error);
      }
      // The default project has to be one the account can see; it is kept as Jira writes its key.
      let defaultRepo = input.defaultRepo ?? null;
      if (defaultRepo) {
        try {
          defaultRepo = (
            await service.gatewayFor(credential).repository(defaultRepo)
          ).fullName;
        } catch (error) {
          if (
            error instanceof ExternalApiError &&
            error.code !== JIRA_UNREACHABLE
          )
            throw projectRefusal(
              'Jira has no such project that this account can see.',
            );
          throw externalApiError(error);
        }
      }
      const now = new Date();
      const values = {
        token: service.seal(credential),
        site: keepDemo ? str(existing!.site) : normalizeSite(site!),
        login,
        defaultRepo,
        enabled: true,
        lastError: null,
        updatedAt: now,
      };
      await service.save(
        existing
          ? values
          : {
              ...values,
              id: JIRA_APP_ID,
              webhookSecret: service.seal(service.newWebhookSecret()),
              createdAt: now,
            },
        Boolean(existing),
      );
      return c.json({ data: appView(service, await service.app()) });
    },
  );

  // A POST so that a token not saved yet goes in the body, never in a URL.
  routes.post(
    '/supportJira/repositories',
    authenticate,
    authorization,
    requireSettings(JIRA_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'List the projects a credential can see',
      operationId: 'listSupportJiraProjects',
      description:
        'To pick the default project from while the connection is set up: with the token typed, before it is saved, or the saved one. Empty when there is neither, or Jira refuses it. Requires `support.jira` `update`.',
      responses: {
        '200': dataResponse(ProjectView.array(), 'The projects, by name.'),
        ...apiErrorResponses,
      },
    }),
    apiValidator('json', RepositoriesInput),
    async (c) => {
      const input = c.req.valid('json');
      const service = jira();
      const existing = await service.app();
      try {
        let credential: string | null = null;
        if (input.token) {
          const saved = savedCredential(service, existing);
          const site = input.site ?? saved?.site;
          const email = input.email ?? saved?.email;
          if (site && email)
            credential = jiraCredentialText({
              site,
              email,
              token: input.token,
            });
        } else if (existing) credential = service.open(str(existing.token));
        if (!credential) return c.json({ data: [] });
        return c.json({ data: await service.repositoriesFor(credential) });
      } catch (error) {
        // A credential Jira refuses is told on saving; here it only offers nothing.
        if (error instanceof ExternalApiError) return c.json({ data: [] });
        throw error;
      }
    },
  );

  routes.delete(
    '/supportJira',
    authenticate,
    authorization,
    requireSettings(JIRA_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Disconnect Jira',
      operationId: 'deleteSupportJira',
      description:
        'Deletes the saved credential, the account it is and the webhook’s secret; connecting again makes a new secret. Tasks following an issue keep what they last read. Requires `support.jira` `update`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => {
      const service = jira();
      await service.disconnect();
      return c.json({ data: appView(service, undefined) });
    },
  );

  return routes;
}
