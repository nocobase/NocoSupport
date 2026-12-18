import {
  JIRA_UNREACHABLE,
  JiraApiError,
  type JiraCredential,
  type JiraService,
  isJiraSite,
  normalizeSite,
} from '@nocobase/app-plugin-jira/server';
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
  newWebhookSecret,
  type SupportJira,
  supportJiraToken,
} from '../../providers/support-jira.js';
import { JIRA_SETTINGS } from '../../support/resources.js';
import { externalApiError } from './task-external.js';
import { requireSettings, SUPPORT_DOMAIN, type SupportEnv } from './shared.js';
import {
  requireSealing,
  saveTrackerConnection,
  trackerView,
  trackerWebhookRoutes,
} from './tracker-settings.js';

// Jira in settings, and its webhook. The connection is support's row of `connections` (`@nocobase/app-plugin-jira`): the
// site and an account's email are its settings, the API token and the webhook's secret its secrets. Only someone who may
// change the connection reads the webhook's secret back, as Jira needs it pasted once.

const tags = ['Jira tasks'];
const WEBHOOK_PATH = '/webhooks/jira';

/** Where Jira delivers, as its webhook already says; handed to support's connection, whose plugin checks the signature. */
export const jiraWebhookRoutes: AppRootRouteContribution<Application> =
  trackerWebhookRoutes(
    WEBHOOK_PATH,
    (app) => app.container.resolve(supportJiraToken),
    5 * 1024 * 1024,
  );

const Site = z
  .string()
  .trim()
  .min(1)
  .max(255)
  // Where the API token is sent: an `https:` address of a public host, without a user, query or fragment.
  .refine(isJiraSite, {
    message: 'Write the site, such as acme.atlassian.net.',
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
});

const AppView = z
  .strictObject({
    configured: z.boolean(),
    enabled: z.boolean(),
    site: z.string().nullable(),
    login: z.string().nullable(),
    lastWebhookAt: z.string().nullable(),
    lastSyncAt: z.string().nullable(),
    lastError: z.string().nullable(),
    demo: z.boolean().meta({
      description:
        'The demo dataset’s connection: it plays Jira with a made-up project and never reaches it.',
    }),
  })
  .meta({ ref: 'SupportJiraApp' });

const WebhookSetup = z
  .strictObject({
    path: z.string().meta({
      description: 'To add to the deployment’s public origin.',
    }),
    secret: z.string(),
  })
  .meta({ ref: 'SupportJiraWebhookSetup' });

async function appView(jira: SupportJira) {
  const { record, ...view } = await trackerView(jira);
  const site = record?.settings.site;
  return { ...view, site: typeof site === 'string' && site ? site : null };
}

/** The saved credential's parts, for what a request leaves out; nothing for the demo's or none. */
async function savedCredential(
  jira: SupportJira,
): Promise<JiraCredential | null> {
  if (!(await jira.record())) return null;
  const open = await jira.open();
  if (!open) return null;
  const site = open.settings.site;
  const email = open.settings.email;
  return {
    site: typeof site === 'string' ? site : '',
    email: typeof email === 'string' ? email : '',
    token: open.secrets.token ?? '',
  };
}

export interface JiraRouteDeps {
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  publicBasePath: () => string;
  jira: () => SupportJira;
  plugin: () => JiraService;
}

export function jiraRoutes(deps: JiraRouteDeps): Hono<SupportEnv> {
  const { authenticate, authorization, publicBasePath, jira, plugin } = deps;
  const routes = new Hono<SupportEnv>();
  const gateway = (credential: JiraCredential) =>
    plugin().gatewayFor({ connectionId: jira().connectionId, credential });

  routes.get(
    '/supportJira',
    authenticate,
    authorization,
    requireSettings(JIRA_SETTINGS, 'read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'Read the Jira connection',
      operationId: 'getSupportJira',
      description:
        'The API token is never answered. Requires `support.jira` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: await appView(jira()) }),
  );

  routes.get(
    '/supportJira/webhookSetup',
    authenticate,
    authorization,
    requireSettings(JIRA_SETTINGS, 'update'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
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
      const open = (await jira().record()) ? await jira().open() : undefined;
      // The answer holds the secret in plain text: never kept by a browser or a shared cache.
      c.header('Cache-Control', 'private, no-store');
      return c.json({
        data: open
          ? {
              path: `${publicBasePath()}${WEBHOOK_PATH}`,
              secret: open.secrets.webhookSecret ?? '',
            }
          : null,
      });
    },
  );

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
        'Checks the credential with Jira before saving it. Requires `support.jira` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'Jira refused the credential (`JIRA_CREDENTIALS_REFUSED`), the application has no master keys (`JIRA_SECRETS_NOT_CONFIGURED`), or Jira could not be reached (`JIRA_UNREACHABLE`).',
        ),
      },
    }),
    apiValidator('json', AppInput),
    async (c) => {
      const input = c.req.valid('json');
      const service = jira();
      requireSealing(service, 'token');
      const existing = await savedCredential(service);
      const demo = Boolean(existing) && (await service.isDemo());
      // What is left out is the saved credential's, unless that is the demo's, which has none to give.
      const saved = demo ? null : existing;
      const site = input.site ?? saved?.site;
      const email = input.email ?? saved?.email;
      // The saved token was given for the saved site: another site needs the token typed again.
      const sameSite =
        !!saved && !!site && normalizeSite(site) === normalizeSite(saved.site);
      const token = input.token ?? (sameSite ? saved?.token : undefined);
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
      const credential: JiraCredential = keepDemo
        ? existing!
        : { site: normalizeSite(site!), email: email!.trim(), token: token! };
      try {
        await gateway(credential).viewer();
      } catch (error) {
        if (error instanceof JiraApiError && error.code !== JIRA_UNREACHABLE)
          throw new ApiError({
            status: 'INVALID_ARGUMENT',
            reason: 'JIRA_CREDENTIALS_REFUSED',
            domain: SUPPORT_DOMAIN,
            message: 'Jira refused this site, email and API token.',
            metadata: { code: error.code, field: 'token' },
          });
        throw externalApiError(error);
      }
      const webhookSecret = (await service.open())?.secrets.webhookSecret;
      await saveTrackerConnection(service, {
        settings: { site: credential.site, email: credential.email },
        secrets: {
          token: credential.token,
          // Made when the connection is first saved, for Jira's webhook; kept after.
          ...(webhookSecret ? {} : { webhookSecret: newWebhookSecret() }),
        },
      });
      return c.json({ data: await appView(service) });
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
      return c.json({ data: await appView(service) });
    },
  );

  return routes;
}
