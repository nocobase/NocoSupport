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

import { supportGithubToken } from '../../providers/support-github.js';
import {
  GITHUB_FORBIDDEN,
  GITHUB_NOT_FOUND,
  GITHUB_RATE_LIMITED,
  GITHUB_UNREACHABLE,
  GithubApiError,
  isGithubRepo,
} from '../../providers/support-github/gateway.js';
import {
  agentReposOf,
  MOST_AGENT_REPOS,
} from '../../providers/support-github/agent-reader.js';
import {
  GITHUB_APP_ID,
  type SupportGithubService,
} from '../../providers/support-github/service.js';
import { GITHUB_SETTINGS } from '../../support/resources.js';
import {
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';

// GitHub in settings, and its webhook. The token and the secret go in here; only someone who may change the connection
// reads the secret back, as GitHub needs it pasted once.

type Row = Record<string, unknown>;

const tags = ['GitHub tasks'];
const WEBHOOK_PATH = '/webhooks/github';

/** Signed with the secret this connection made; public because GitHub has no session. */
export const githubWebhookRoutes: AppRootRouteContribution<Application> =
  defineRootRoutes((app) => {
    const router = new Hono();
    router.post(
      WEBHOOK_PATH,
      // GitHub caps a delivery at 25 MB; an issue's event is far smaller.
      bodyLimit({
        maxSize: 25 * 1024 * 1024,
        onError: (c) => c.text('Payload Too Large', 413),
      }),
      async (c) => {
        const body = new Uint8Array(await c.req.raw.arrayBuffer());
        const kept = await app.container
          .resolve(supportGithubToken)
          .accept(
            body,
            c.req.header('x-hub-signature-256'),
            c.req.header('x-github-event'),
          );
        return kept ? c.text('OK', 200) : c.text('Unauthorized', 401);
      },
    );
    return router;
  });

const Repo = z.string().trim().max(255).refine(isGithubRepo, {
  message: 'Write it as owner/repository.',
});

const AppInput = z.strictObject({
  token: z.string().trim().min(1).max(1024).optional().meta({
    description: 'Required the first time; left out, the saved one stays.',
  }),
  defaultRepo: Repo.nullable().meta({
    description: 'Where a new issue goes unless the person says otherwise.',
  }),
  enabled: z.boolean().optional().meta({
    description:
      'Left out, the connection is on: settings no longer pause it, they disconnect it.',
  }),
  agentRepos: z.array(Repo).max(MOST_AGENT_REPOS).optional().meta({
    description:
      'The repositories the agents may read (issues, pull requests, releases, commits, code), apart from the default repository. Left out, the saved list stays.',
  }),
});

const AgentRepoView = z
  .strictObject({
    fullName: z.string(),
    contents: z.boolean().meta({
      description:
        'Whether the token read the repository’s contents when saved: without it, releases, commits and code cannot be read.',
    }),
  })
  .meta({ ref: 'SupportGithubAgentRepo' });

const AppView = z
  .strictObject({
    configured: z.boolean(),
    enabled: z.boolean(),
    login: z.string().nullable(),
    defaultRepo: z.string().nullable(),
    lastWebhookAt: z.string().nullable(),
    lastSyncAt: z.string().nullable(),
    lastError: z.string().nullable(),
    agentRepos: AgentRepoView.array(),
    demo: z.boolean().meta({
      description:
        'The demo dataset’s connection: it plays GitHub with a made-up repository and never reaches it.',
    }),
  })
  .meta({ ref: 'SupportGithubApp' });

const RepositoriesInput = z.strictObject({
  token: z.string().trim().min(1).max(1024).optional().meta({
    description: 'A token not saved yet; left out, the saved one.',
  }),
});

const GithubRepositoryView = z
  .strictObject({ fullName: z.string(), private: z.boolean() })
  .meta({ ref: 'SupportGithubSettingsRepository' });

const WebhookSetup = z
  .strictObject({
    path: z.string().meta({
      description: 'To add to the deployment’s public origin.',
    }),
    secret: z.string(),
  })
  .meta({ ref: 'SupportGithubWebhookSetup' });

const isoOf = (value: unknown): string | null =>
  value ? new Date(value as string).toISOString() : null;

const appView = (app: Row | undefined, demo = false) => ({
  configured: Boolean(app),
  enabled: Boolean(app?.enabled),
  login: app?.login ? str(app.login) : null,
  defaultRepo: app?.defaultRepo ? str(app.defaultRepo) : null,
  lastWebhookAt: isoOf(app?.lastWebhookAt),
  lastSyncAt: isoOf(app?.lastSyncAt),
  lastError: app?.lastError ? str(app.lastError) : null,
  agentRepos: agentReposOf(app),
  demo,
});

/** What GitHub answered, as this application says it. */
export function githubApiError(error: unknown): unknown {
  if (!(error instanceof GithubApiError)) return error;
  if (error.code === GITHUB_NOT_FOUND)
    return new ApiError({
      status: 'INVALID_ARGUMENT',
      reason: 'GITHUB_NOT_FOUND',
      domain: SUPPORT_DOMAIN,
      message: 'GitHub has no such issue or repository this token can see.',
    });
  if (error.code === GITHUB_UNREACHABLE)
    return new ApiError({
      status: 'FAILED_PRECONDITION',
      reason: 'GITHUB_UNREACHABLE',
      domain: SUPPORT_DOMAIN,
      message: 'GitHub could not be reached from this server.',
    });
  return new ApiError({
    status: 'FAILED_PRECONDITION',
    reason: 'GITHUB_REFUSED',
    domain: SUPPORT_DOMAIN,
    message: 'GitHub refused this with the saved token.',
    metadata: { code: error.code },
  });
}

export interface GithubRouteDeps {
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  publicBasePath: () => string;
  github: () => SupportGithubService;
}

export function githubRoutes(deps: GithubRouteDeps): Hono<SupportEnv> {
  const { authenticate, authorization, publicBasePath, github } = deps;
  const routes = new Hono<SupportEnv>();

  routes.get(
    '/supportGithub',
    authenticate,
    authorization,
    requireSettings(GITHUB_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'Read the GitHub connection',
      operationId: 'getSupportGithub',
      description:
        'The token is never answered. Requires `support.github` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => {
      const service = github();
      const app = await service.app();
      return c.json({
        data: appView(app, Boolean(app) && service.isDemoApp(app!)),
      });
    },
  );

  routes.get(
    '/supportGithub/webhookSetup',
    authenticate,
    authorization,
    requireSettings(GITHUB_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Read what GitHub’s webhook needs',
      operationId: 'getSupportGithubWebhookSetup',
      description: 'Requires `support.github` `update`.',
      responses: {
        '200': dataResponse(WebhookSetup.nullable()),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const service = github();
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

  const repoRefusal = (reason: string, message: string): ApiError =>
    new ApiError({
      status: 'INVALID_ARGUMENT',
      reason,
      domain: SUPPORT_DOMAIN,
      message,
      fieldViolations: [{ field: 'defaultRepo', description: message }],
    });

  /**
   * Why GitHub would not give a repository checked on saving, under the field it was chosen in: it has none the token
   * can see (`…_NOT_FOUND`, GitHub answering a private one it hides as it answers one that does not exist), it refused
   * the token there (`…_FORBIDDEN`, with GitHub's words in `metadata.detail`, such as an organization's rule on personal
   * tokens), or it asked to wait (`GITHUB_RATE_LIMITED`). An unreachable GitHub is not the repository's doing.
   */
  const repoProblem = (
    error: unknown,
    field: 'defaultRepo' | 'agentRepos',
    repo: string,
  ): unknown => {
    if (!(error instanceof GithubApiError) || error.code === GITHUB_UNREACHABLE)
      return githubApiError(error);
    const prefix =
      field === 'defaultRepo' ? 'GITHUB_REPO' : 'GITHUB_AGENT_REPO';
    const refusal = (
      reason: string,
      message: string,
      metadata: Record<string, string> = {},
      status: 'INVALID_ARGUMENT' | 'RESOURCE_EXHAUSTED' = 'INVALID_ARGUMENT',
    ) =>
      new ApiError({
        status,
        reason,
        domain: SUPPORT_DOMAIN,
        message,
        metadata: { repo, ...metadata },
        fieldViolations: [{ field, description: message }],
      });
    if (error.code === GITHUB_RATE_LIMITED)
      return refusal(
        'GITHUB_RATE_LIMITED',
        'GitHub asked to wait before it is asked again.',
        {},
        'RESOURCE_EXHAUSTED',
      );
    if (error.code === GITHUB_FORBIDDEN)
      return refusal(
        `${prefix}_FORBIDDEN`,
        `GitHub refused this token on ${repo}.`,
        error.detail ? { detail: error.detail } : {},
      );
    return refusal(
      `${prefix}_NOT_FOUND`,
      `GitHub has no repository ${repo} that this token can see.`,
    );
  };

  routes.put(
    '/supportGithub',
    authenticate,
    authorization,
    requireSettings(GITHUB_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Connect GitHub',
      operationId: 'setSupportGithub',
      description:
        'Checks the token, the default repository and each agent-readable repository with GitHub before saving them; repositories are kept as GitHub names them, and each agent-readable one with whether the token reads its contents. Requires `support.github` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'GitHub refused the token (`GITHUB_CREDENTIALS_REFUSED`), has no default repository the token can see (`GITHUB_REPO_NOT_FOUND`), refuses the token there (`GITHUB_REPO_FORBIDDEN`, with what GitHub said in `metadata.detail`) or has issues turned off there (`GITHUB_REPO_NO_ISSUES`), has no agent-readable repository the token can see (`GITHUB_AGENT_REPO_NOT_FOUND`) or refuses the token there (`GITHUB_AGENT_REPO_FORBIDDEN`), each with the repository in `metadata.repo`, asks to wait (`GITHUB_RATE_LIMITED`), the application has no master keys (`GITHUB_SECRETS_NOT_CONFIGURED`), or GitHub could not be reached (`GITHUB_UNREACHABLE`).',
        ),
      },
    }),
    apiValidator('json', AppInput),
    async (c) => {
      const input = c.req.valid('json');
      const service = github();
      if (!service.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'GITHUB_SECRETS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message: 'The application has no master keys to keep the token with.',
        });
      const existing = await service.app();
      if (!input.token && !existing)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'INVALID_INPUT',
          domain: SUPPORT_DOMAIN,
          message: 'Enter the token.',
          fieldViolations: [
            { field: 'token', description: 'Enter this token.' },
          ],
        });
      const token = input.token ?? service.open(str(existing?.token));
      let login: string;
      try {
        ({ login } = await service.gatewayFor(token).viewer());
      } catch (error) {
        if (
          error instanceof GithubApiError &&
          error.code !== GITHUB_UNREACHABLE
        )
          throw new ApiError({
            status: 'INVALID_ARGUMENT',
            reason: 'GITHUB_CREDENTIALS_REFUSED',
            domain: SUPPORT_DOMAIN,
            message: 'GitHub refused this token.',
            metadata: { code: error.code, field: 'token' },
          });
        throw githubApiError(error);
      }
      // The default repository has to be one the token reaches and that takes issues; it is kept as GitHub spells it.
      let defaultRepo = input.defaultRepo ?? null;
      if (defaultRepo) {
        let found: { readonly fullName: string; readonly hasIssues: boolean };
        try {
          found = await service.gatewayFor(token).repository(defaultRepo);
        } catch (error) {
          throw repoProblem(error, 'defaultRepo', defaultRepo);
        }
        if (!found.hasIssues)
          throw repoRefusal(
            'GITHUB_REPO_NO_ISSUES',
            'This repository has issues turned off.',
          );
        defaultRepo = found.fullName;
      }
      // Each repository the agents may read, as GitHub spells it, with whether the token reads its contents. Without
      // that it is still kept: issues and pull requests can be read, and the page says what cannot.
      let agentRepos = input.agentRepos ? [] : agentReposOf(existing);
      for (const repo of input.agentRepos ?? []) {
        const gateway = service.gatewayFor(token);
        let fullName: string;
        let contents: boolean;
        try {
          ({ fullName } = await gateway.repository(repo));
          contents = await gateway.readsContents(fullName);
        } catch (error) {
          throw repoProblem(error, 'agentRepos', repo);
        }
        if (
          !agentRepos.some(
            (one) => one.fullName.toLowerCase() === fullName.toLowerCase(),
          )
        )
          agentRepos = [...agentRepos, { fullName, contents }];
      }
      const now = new Date();
      const values = {
        token: service.seal(token),
        login,
        defaultRepo,
        agentRepos,
        enabled: input.enabled ?? true,
        lastError: null,
        updatedAt: now,
      };
      await service.save(
        existing
          ? values
          : {
              ...values,
              id: GITHUB_APP_ID,
              webhookSecret: service.seal(service.newWebhookSecret()),
              createdAt: now,
            },
        Boolean(existing),
      );
      const saved = await service.app();
      return c.json({
        data: appView(saved, Boolean(saved) && service.isDemoApp(saved!)),
      });
    },
  );

  // A POST so that a token not saved yet goes in the body, never in a URL.
  routes.post(
    '/supportGithub/repositories',
    authenticate,
    authorization,
    requireSettings(GITHUB_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'List the repositories a token can read',
      operationId: 'listSupportGithubRepositories',
      description:
        'To pick the default repository from while the connection is set up: with the token typed, before it is saved, or the saved one. Empty when there is neither, or GitHub refuses the token. Requires `support.github` `update`.',
      responses: {
        '200': dataResponse(
          GithubRepositoryView.array(),
          'The repositories that take issues, most recently changed first.',
        ),
        ...apiErrorResponses,
      },
    }),
    apiValidator('json', RepositoriesInput),
    async (c) => {
      const { token: typed } = c.req.valid('json');
      const service = github();
      const saved = typed ? undefined : await service.app();
      if (!typed && !saved) return c.json({ data: [] });
      try {
        const token = typed ?? service.open(str(saved?.token));
        return c.json({
          data: await service.repositoriesFor(token),
        });
      } catch (error) {
        // A token GitHub refuses is told on saving; here it only offers nothing.
        if (error instanceof GithubApiError) return c.json({ data: [] });
        throw error;
      }
    },
  );

  routes.delete(
    '/supportGithub',
    authenticate,
    authorization,
    requireSettings(GITHUB_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Disconnect GitHub',
      operationId: 'deleteSupportGithub',
      description:
        'Deletes the saved token, the account it belongs to and the webhook’s secret; connecting again makes a new secret. Tasks following an issue or a pull request keep what they last read. Requires `support.github` `update`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => {
      const service = github();
      await service.disconnect();
      return c.json({ data: appView(undefined) });
    },
  );

  return routes;
}
