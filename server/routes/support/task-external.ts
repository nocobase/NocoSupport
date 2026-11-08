import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import { type Context, Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import {
  type GithubRef,
  isGithubRepo,
} from '../../providers/support-github/gateway.js';
import {
  type SupportGithubService,
  TaskExternalError,
} from '../../providers/support-github/service.js';
import { githubApiError } from './github.js';
import { SUPPORT_DOMAIN, type SupportEnv, userIdOf } from './shared.js';
import { TaskDetail } from './task-schemas.js';

// A task becoming an issue on GitHub, and back. These act for a person, who chose to send the task's words to GitHub.

const tags = ['GitHub tasks'];

const TaskParams = z.object({ taskId: z.string().min(1).max(64) });
const LinkInput = z.strictObject({
  url: z.string().trim().min(1).max(1024).meta({
    description: 'A link to the issue or pull request, or `owner/repo#12`.',
  }),
});
const IssueInput = z.strictObject({
  repo: z.string().trim().max(255).refine(isGithubRepo, {
    message: 'Write it as owner/repository.',
  }),
});

export interface TaskExternalRouteDeps {
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  /** `support.tasks` `handle`, ahead of the task the URL names. */
  handling: MiddlewareHandler<SupportEnv>;
  /** Permission on the task the URL names, ahead of the declaration and the validators. */
  onTask: MiddlewareHandler<SupportEnv>;
  github: () => SupportGithubService;
  /** The task as its page shows it to this caller. */
  view: (c: Context<SupportEnv>, taskId: string) => Promise<unknown>;
}

export const notConnected = (): ApiError =>
  new ApiError({
    status: 'FAILED_PRECONDITION',
    reason: 'GITHUB_NOT_CONNECTED',
    domain: SUPPORT_DOMAIN,
    message: 'GitHub is not connected.',
  });

export function externalError(error: unknown): unknown {
  if (!(error instanceof TaskExternalError)) return githubApiError(error);
  if (error.reason === 'RECORD_CHANGED' || error.reason === 'TASK_NOT_FOUND')
    return new ApiError({
      status: 'ABORTED',
      reason: 'RECORD_CHANGED',
      domain: SUPPORT_DOMAIN,
      message: 'Someone changed the task since it was read.',
    });
  return new ApiError({
    status: 'FAILED_PRECONDITION',
    reason: error.reason,
    domain: SUPPORT_DOMAIN,
    message:
      error.reason === 'EXTERNAL_ALREADY_LINKED'
        ? 'Another task already follows this issue.'
        : error.reason === 'TASK_ALREADY_EXTERNAL'
          ? 'This task already follows an issue.'
          : 'This task does not follow an issue.',
    ...(error.detail ? { metadata: { ...error.detail } } : {}),
  });
}

/** The issue a pasted link names, or the refusal that says it names none, on the field it came in. */
export function refOrRefuse(
  service: SupportGithubService,
  url: string,
  field: string,
): GithubRef {
  const ref = service.parseRef(url);
  if (ref) return ref;
  throw new ApiError({
    status: 'INVALID_ARGUMENT',
    reason: 'INVALID_INPUT',
    domain: SUPPORT_DOMAIN,
    message: 'That is not a link to a GitHub issue.',
    fieldViolations: [{ field, description: 'Paste a link to an issue.' }],
  });
}

export function taskExternalRoutes(
  deps: TaskExternalRouteDeps,
): Hono<SupportEnv> {
  const { authenticate, authorization, handling, onTask, github, view } = deps;
  const routes = new Hono<SupportEnv>();
  const refusals = {
    ...apiErrorResponses,
    '400': apiErrorResponse(
      400,
      'GitHub is not connected (`GITHUB_NOT_CONNECTED`), has no such issue (`GITHUB_NOT_FOUND`), refused (`GITHUB_REFUSED`) or could not be reached (`GITHUB_UNREACHABLE`); the task already follows one (`TASK_ALREADY_EXTERNAL`), follows none (`TASK_NOT_EXTERNAL`), or another task does (`EXTERNAL_ALREADY_LINKED`).',
    ),
    '409': apiErrorResponse(
      409,
      'Someone changed the task since it was read (`RECORD_CHANGED`).',
    ),
  };

  routes.post(
    '/tasks/:taskId/externalLink',
    authenticate,
    authorization,
    handling,
    onTask,
    describeRoute({
      tags,
      summary: 'Make a task follow a GitHub issue',
      operationId: 'linkTaskExternal',
      description:
        'The issue’s title, description and status replace the task’s; what the description said moves to a note. Requires `support.tasks` `handle` on this task.',
      responses: { '200': dataResponse(TaskDetail), ...refusals },
    }),
    apiValidator('param', TaskParams),
    apiValidator('json', LinkInput),
    async (c) => {
      const { taskId } = c.req.valid('param');
      const service = github();
      const app = await service.enabledApp();
      if (!app) throw notConnected();
      const ref = refOrRefuse(service, c.req.valid('json').url, 'url');
      try {
        await service.link(app, taskId, ref, userIdOf(c));
      } catch (error) {
        throw externalError(error);
      }
      return c.json({ data: await view(c, taskId) });
    },
  );

  routes.post(
    '/tasks/:taskId/externalIssue',
    authenticate,
    authorization,
    handling,
    onTask,
    describeRoute({
      tags,
      summary: 'Open a GitHub issue from a task',
      operationId: 'createTaskExternalIssue',
      description:
        'Sends the task’s title and description to GitHub; the task then follows the new issue. Requires `support.tasks` `handle` on this task.',
      responses: { '200': dataResponse(TaskDetail), ...refusals },
    }),
    apiValidator('param', TaskParams),
    apiValidator('json', IssueInput),
    async (c) => {
      const { taskId } = c.req.valid('param');
      const service = github();
      const app = await service.enabledApp();
      if (!app) throw notConnected();
      try {
        await service.createIssue(
          app,
          taskId,
          c.req.valid('json').repo,
          userIdOf(c),
        );
      } catch (error) {
        throw externalError(error);
      }
      return c.json({ data: await view(c, taskId) });
    },
  );

  routes.delete(
    '/tasks/:taskId/externalLink',
    authenticate,
    authorization,
    handling,
    onTask,
    describeRoute({
      tags,
      summary: 'Stop a task following its GitHub issue',
      operationId: 'unlinkTaskExternal',
      description:
        'The task keeps what it reads now and is ours again; nothing changes on GitHub. Requires `support.tasks` `handle` on this task.',
      responses: { '200': dataResponse(TaskDetail), ...refusals },
    }),
    apiValidator('param', TaskParams),
    async (c) => {
      const { taskId } = c.req.valid('param');
      try {
        await github().unlink(taskId, userIdOf(c));
      } catch (error) {
        throw externalError(error);
      }
      return c.json({ data: await view(c, taskId) });
    },
  );

  return routes;
}
