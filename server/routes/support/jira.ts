import {
  isJiraProjectKey,
  JIRA_UNREACHABLE,
  JiraApiError,
  type JiraCredential,
  type JiraService,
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
// change the connection reads the webhook's secret back, as Jira needs it pasted once. The default project stays
// support's.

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
      requireSealing(service, 'token');
      const existing = await savedCredential(service);
      const demo = Boolean(existing) && (await service.isDemo());
      // What is left out is the saved credential's, unless that is the demo's, which has none to give.
      const saved = demo ? null : existing;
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
      // The default project has to be one the account can see; it is kept as Jira writes its key.
      let defaultRepo = input.defaultRepo ?? null;
      if (defaultRepo) {
        try {
          defaultRepo = (await gateway(credential).repository(defaultRepo))
            .fullName;
        } catch (error) {
          if (error instanceof JiraApiError && error.code !== JIRA_UNREACHABLE)
            throw projectRefusal(
              'Jira has no such project that this account can see.',
            );
          throw externalApiError(error);
        }
      }
      const webhookSecret = (await service.open())?.secrets.webhookSecret;
      await service.updateRow({ defaultRepo });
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
      const saved = await savedCredential(jira());
      let credential: JiraCredential | null = null;
      if (input.token) {
        const site = input.site ?? saved?.site;
        const email = input.email ?? saved?.email;
        if (site && email)
          credential = {
            site: normalizeSite(site),
            email,
            token: input.token,
          };
      } else credential = saved;
      if (!credential) return c.json({ data: [] });
      try {
        return c.json({ data: await gateway(credential).repositories() });
      } catch (error) {
        // A credential Jira refuses is told on saving; here it only offers nothing.
        if (error instanceof JiraApiError) return c.json({ data: [] });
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
      return c.json({ data: await appView(service) });
    },
  );

  return routes;
}
