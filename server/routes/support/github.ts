import {
  GITHUB_FORBIDDEN,
  GITHUB_NOT_FOUND,
  GITHUB_RATE_LIMITED,
  GITHUB_UNREACHABLE,
  GithubApiError,
  type GithubService,
  isGithubRepo,
} from '@nocobase/app-plugin-github/server';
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
  type SupportGithub,
  supportGithubToken,
} from '../../providers/support-github.js';
import { MOST_AGENT_REPOS } from '../../providers/support-github/agent-reader.js';
import { GITHUB_SETTINGS } from '../../support/resources.js';
import { requireSettings, SUPPORT_DOMAIN, type SupportEnv } from './shared.js';
import {
  requireSealing,
  saveTrackerConnection,
  trackerView,
  trackerWebhookRoutes,
} from './tracker-settings.js';

// GitHub in settings, and its webhook. The connection is support's row of `connections` (`@nocobase/app-plugin-github`);
// the token and the secret go in here, and only someone who may change the connection reads the secret back, as GitHub
// needs it pasted once. Where new issues go and which repositories the agents may read stay support's.

const tags = ['GitHub tasks'];
const WEBHOOK_PATH = '/webhooks/github';

/**
 * Where GitHub delivers, as every repository's webhook already says: kept as it was when GitHub became a connection, and
 * handed to support's connection, whose plugin checks the signature. GitHub caps a delivery at 25 MB.
 */
export const githubWebhookRoutes: AppRootRouteContribution<Application> =
  trackerWebhookRoutes(
    WEBHOOK_PATH,
    (app) => app.container.resolve(supportGithubToken),
    25 * 1024 * 1024,
  );

const Repo = z.string().trim().max(255).refine(isGithubRepo, {
  message: 'Write it as owner/repository.',
});

const AppInput = z.strictObject({
  token: z.string().trim().min(1).max(1024).optional().meta({
    description: 'Required the first time; left out, the saved one stays.',
  }),
  enabled: z.boolean().optional().meta({
    description:
      'Left out, the connection is on: settings no longer pause it, they disconnect it.',
  }),
  agentRepos: z.array(Repo).max(MOST_AGENT_REPOS).optional().meta({
    description:
      'The repositories the agents may read (issues, pull requests, releases, commits, code). Left out, the saved list stays.',
  }),
});

const AgentReposInput = z.strictObject({
  agentRepos: z.array(Repo).max(MOST_AGENT_REPOS).meta({
    description:
      'The repositories the agents may read (issues, pull requests, releases, commits, code), in place of the saved list.',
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
    connectionId: z.string().meta({
      description:
        'The id of Support’s GitHub connection, the one its tasks and the agents use, connected or not.',
    }),
    enabled: z.boolean(),
    login: z.string().nullable(),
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

async function appView(github: SupportGithub) {
  const { record, ...view } = await trackerView(github);
  return {
    ...view,
    connectionId: github.connectionId,
    agentRepos: record ? await github.agentRepos() : [],
  };
}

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
  github: () => SupportGithub;
  plugin: () => GithubService;
}

export function githubRoutes(deps: GithubRouteDeps): Hono<SupportEnv> {
  const { authenticate, authorization, publicBasePath, github, plugin } = deps;
  const gateway = (token: string) =>
    plugin().gatewayFor({ connectionId: github().connectionId, token });
  const routes = new Hono<SupportEnv>();

  routes.get(
    '/supportGithub',
    authenticate,
    authorization,
    requireSettings(GITHUB_SETTINGS, 'read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'Read the GitHub connection',
      operationId: 'getSupportGithub',
      description:
        'The token is never answered. Requires `support.github` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: await appView(github()) }),
  );

  routes.get(
    '/supportGithub/webhookSetup',
    authenticate,
    authorization,
    requireSettings(GITHUB_SETTINGS, 'update'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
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
      const open = await github().open();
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

  /**
   * Why GitHub would not give a repository the agents may read, checked on saving: it has none the token
   * can see (`…_NOT_FOUND`, GitHub answering a private one it hides as it answers one that does not exist), it refused
   * the token there (`…_FORBIDDEN`, with GitHub's words in `metadata.detail`, such as an organization's rule on personal
   * tokens), or it asked to wait (`GITHUB_RATE_LIMITED`). An unreachable GitHub is not the repository's doing.
   */
  const repoProblem = (error: unknown, repo: string): unknown => {
    if (!(error instanceof GithubApiError) || error.code === GITHUB_UNREACHABLE)
      return githubApiError(error);
    const prefix = 'GITHUB_AGENT_REPO';
    const field = 'agentRepos';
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

  /**
   * Each repository the agents may read, as GitHub spells it, with whether the token reads its contents. Without that it
   * is still kept: issues and pull requests can be read, and the page says what cannot.
   */
  async function checkAgentRepos(
    token: string,
    repos: readonly string[],
  ): Promise<{ fullName: string; contents: boolean }[]> {
    const reader = gateway(token);
    const checked: { fullName: string; contents: boolean }[] = [];
    for (const repo of repos) {
      let fullName: string;
      let contents: boolean;
      try {
        ({ fullName } = await reader.repository(repo));
        contents = await reader.readsContents(fullName);
      } catch (error) {
        throw repoProblem(error, repo);
      }
      if (
        !checked.some(
          (one) => one.fullName.toLowerCase() === fullName.toLowerCase(),
        )
      )
        checked.push({ fullName, contents });
    }
    return checked;
  }

  // The agents' repositories alone, from the GitHub connection's page: the token and the connection stay as they are.
  routes.put(
    '/supportGithub/agentRepos',
    authenticate,
    authorization,
    requireSettings(GITHUB_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Save the repositories the agents may read',
      operationId: 'updateSupportGithubAgentRepos',
      description:
        'Checks each repository with GitHub through the saved token and keeps it as GitHub names it, with whether the token reads its contents; the token and the connection are left as they are. Requires `support.github` `update`.',
      responses: {
        '200': dataResponse(AgentRepoView.array()),
        '400': apiErrorResponse(
          400,
          'GitHub is not connected (`GITHUB_NOT_CONNECTED`), has no such repository the token can see (`GITHUB_AGENT_REPO_NOT_FOUND`) or refuses the token there (`GITHUB_AGENT_REPO_FORBIDDEN`), each with the repository in `metadata.repo`, or asks to wait (`GITHUB_RATE_LIMITED`).',
        ),
        ...apiErrorResponses,
      },
    }),
    apiValidator('json', AgentReposInput),
    async (c) => {
      const { agentRepos: repos } = c.req.valid('json');
      const service = github();
      const token = (await service.open())?.secrets.token;
      if (!token)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'GITHUB_NOT_CONNECTED',
          domain: SUPPORT_DOMAIN,
          message: 'Connect GitHub first.',
        });
      const agentRepos = await checkAgentRepos(token, repos);
      await service.updateRow({ agentRepos: JSON.stringify(agentRepos) });
      return c.json({ data: await service.agentRepos() });
    },
  );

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
        'Checks the token and each agent-readable repository with GitHub before saving them; repositories are kept as GitHub names them, and each agent-readable one with whether the token reads its contents. Requires `support.github` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'GitHub refused the token (`GITHUB_CREDENTIALS_REFUSED`), has no agent-readable repository the token can see (`GITHUB_AGENT_REPO_NOT_FOUND`) or refuses the token there (`GITHUB_AGENT_REPO_FORBIDDEN`, with what GitHub said in `metadata.detail`), each with the repository in `metadata.repo`, asks to wait (`GITHUB_RATE_LIMITED`), the application has no master keys (`GITHUB_SECRETS_NOT_CONFIGURED`), or GitHub could not be reached (`GITHUB_UNREACHABLE`).',
        ),
      },
    }),
    apiValidator('json', AppInput),
    async (c) => {
      const input = c.req.valid('json');
      const service = github();
      requireSealing(service, 'token');
      const existing = await service.record();
      const saved = existing ? await service.open() : undefined;
      if (!input.token && !saved?.secrets.token)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'INVALID_INPUT',
          domain: SUPPORT_DOMAIN,
          message: 'Enter the token.',
          fieldViolations: [
            { field: 'token', description: 'Enter this token.' },
          ],
        });
      const token = input.token ?? saved?.secrets.token ?? '';
      try {
        await gateway(token).viewer();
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
      const agentRepos = input.agentRepos
        ? await checkAgentRepos(token, input.agentRepos)
        : await service.agentRepos();
      await service.updateRow({ agentRepos: JSON.stringify(agentRepos) });
      await saveTrackerConnection(service, {
        settings: {},
        secrets: {
          token,
          // Made when the connection is first saved, for GitHub's webhook; kept after.
          ...(saved?.secrets.webhookSecret
            ? {}
            : { webhookSecret: newWebhookSecret() }),
        },
        enabled: input.enabled ?? true,
      });
      return c.json({ data: await appView(service) });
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
        'To pick the agents’ repositories from while the connection is set up: with the token typed, before it is saved, or the saved one. Empty when there is neither, or GitHub refuses the token. Requires `support.github` `update`.',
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
      const token = typed ?? (await github().open())?.secrets.token;
      if (!token) return c.json({ data: [] });
      try {
        return c.json({
          data: await gateway(token).repositories({ issuesOnly: true }),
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
      return c.json({ data: await appView(service) });
    },
  );

  return routes;
}
