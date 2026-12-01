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
  IssueTrackerError,
  isIssueTrackingError,
} from '@nocobase/app-plugin-issue-tracking/server';

import {
  type SupportTaskTracking,
  TaskExternalError,
} from '../../providers/support-external/service.js';
import type { SupportTracker } from '../../providers/support-external/tracker.js';
import { SUPPORT_DOMAIN, type SupportEnv, userIdOf } from './shared.js';
import { TaskDetail } from './task-schemas.js';

// A task becoming an issue on another platform (GitHub, Linear…), and back. These act for a person, who chose to send
// the task's words there.

const tags = ['External tasks'];

/** Support's connection on one platform: GitHub's, Linear's… */
export type Tracker = SupportTracker;

/** How each platform is named to people, in messages the API writes. */
const PLATFORM_NAMES: Readonly<Record<string, string>> = {
  github: 'GitHub',
  linear: 'Linear',
  jira: 'Jira',
  studio: 'NocoBase Studio',
};
const nameOf = (platform: string): string =>
  PLATFORM_NAMES[platform] ?? platform;

const TaskParams = z.object({ taskId: z.string().min(1).max(64) });
export interface TaskExternalRouteDeps {
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  /** `support.tasks` `handle`, ahead of the task the URL names. */
  handling: MiddlewareHandler<SupportEnv>;
  /** Permission on the task the URL names, ahead of the declaration and the validators. */
  onTask: MiddlewareHandler<SupportEnv>;
  /** Tasks that follow issues, on every platform. */
  tracking: () => SupportTaskTracking;
  /** The task as its page shows it to this caller. */
  view: (c: Context<SupportEnv>, taskId: string) => Promise<unknown>;
}

export const notConnected = (platform = 'github'): ApiError =>
  new ApiError({
    status: 'FAILED_PRECONDITION',
    reason: `${platform.toUpperCase()}_NOT_CONNECTED`,
    domain: SUPPORT_DOMAIN,
    message: `${nameOf(platform)} is not connected.`,
  });

/**
 * What a platform answered, as this application says it: its own codes, `<PLATFORM>_NOT_FOUND` and
 * `<PLATFORM>_UNREACHABLE` as they are, anything else as `<PLATFORM>_REFUSED`.
 */
export function externalApiError(error: unknown): unknown {
  if (isIssueTrackingError(error, 'CONNECTION_NOT_FOUND'))
    return notConnected(error.details?.platform);
  if (isIssueTrackingError(error, 'INVALID_CONTAINER'))
    return invalidContainer('externalRepo');
  if (!(error instanceof IssueTrackerError)) return error;
  const prefix = error.code.split('_')[0] ?? 'EXTERNAL';
  if (error.code.endsWith('_NOT_FOUND'))
    return new ApiError({
      status: 'INVALID_ARGUMENT',
      reason: error.code,
      domain: SUPPORT_DOMAIN,
      message:
        'The platform has no such issue or container this token can see.',
    });
  if (error.code.endsWith('_OWNER_REQUIRED'))
    return new ApiError({
      status: 'FAILED_PRECONDITION',
      reason: error.code,
      domain: SUPPORT_DOMAIN,
      message:
        'The platform needs a person to own a new issue, and none was found.',
    });
  if (error.code.endsWith('_UNREACHABLE'))
    return new ApiError({
      status: 'FAILED_PRECONDITION',
      reason: error.code,
      domain: SUPPORT_DOMAIN,
      message: 'The platform could not be reached from this server.',
    });
  return new ApiError({
    status: 'FAILED_PRECONDITION',
    reason: `${prefix}_REFUSED`,
    domain: SUPPORT_DOMAIN,
    message: 'The platform refused this with the saved token.',
    metadata: { code: error.code },
  });
}

export function externalError(error: unknown): unknown {
  if (!(error instanceof TaskExternalError)) return externalApiError(error);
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

/**
 * The platform a pasted link names an issue on: the first platform whose links it reads as one. A link no platform
 * reads is refused on the field it came in; one whose platform is not connected says so.
 */
export async function linkTarget(
  trackers: readonly Tracker[],
  url: string,
  field: string,
  platform?: string,
): Promise<{ service: Tracker }> {
  // Named, only that platform reads it: `ENG-123` is Linear's and Jira's alike.
  const readers = platform
    ? trackers.filter((tracker) => tracker.platform === platform)
    : trackers;
  // The first connected platform that reads it; none connected, the first that reads it says it is not.
  let unconnected: Tracker | null = null;
  for (const service of readers) {
    if (service.tracker.parseRef(url) === null) continue;
    if (!(await service.connected())) {
      unconnected ??= service;
      continue;
    }
    return { service };
  }
  if (unconnected) throw notConnected(unconnected.platform);
  throw new ApiError({
    status: 'INVALID_ARGUMENT',
    reason: 'INVALID_INPUT',
    domain: SUPPORT_DOMAIN,
    message: 'That is not a link to an issue.',
    fieldViolations: [{ field, description: 'Paste a link to an issue.' }],
  });
}

/** A platform by name, `github` unless said; refused when it is not connected. */
export async function platformTarget(
  trackers: readonly Tracker[],
  platform: string | undefined,
): Promise<{ service: Tracker }> {
  const name = platform ?? 'github';
  const service = trackers.find((tracker) => tracker.platform === name);
  if (!service || !(await service.connected())) throw notConnected(name);
  return { service };
}

/** A container this platform would not take, refused on the field it came in. */
export function invalidContainer(field: string): ApiError {
  return new ApiError({
    status: 'INVALID_ARGUMENT',
    reason: 'INVALID_INPUT',
    domain: SUPPORT_DOMAIN,
    message: 'That is not where an issue can go on this platform.',
    fieldViolations: [{ field, description: 'Name a repository or team.' }],
  });
}

export function taskExternalRoutes(
  deps: TaskExternalRouteDeps,
): Hono<SupportEnv> {
  const { authenticate, authorization, handling, onTask, tracking, view } =
    deps;
  const routes = new Hono<SupportEnv>();
  const refusals = {
    ...apiErrorResponses,
    '400': apiErrorResponse(
      400,
      'The platform is not connected (`GITHUB_NOT_CONNECTED`, `LINEAR_NOT_CONNECTED`…), has no such issue (`GITHUB_NOT_FOUND`…), refused (`GITHUB_REFUSED`…) or could not be reached (`GITHUB_UNREACHABLE`…); the link names no issue (`INVALID_INPUT`); the task already follows one (`TASK_ALREADY_EXTERNAL`), follows none (`TASK_NOT_EXTERNAL`), or another task does (`EXTERNAL_ALREADY_LINKED`).',
    ),
    '409': apiErrorResponse(
      409,
      'Someone changed the task since it was read (`RECORD_CHANGED`).',
    ),
  };

  // A task follows an issue only from its creation (`POST /tasks`): turning a task of ours into one would replace its
  // own words, status and page, so there is no route for it. It can still stop following one.
  routes.delete(
    '/tasks/:taskId/externalLink',
    authenticate,
    authorization,
    handling,
    onTask,
    describeRoute({
      tags,
      summary: 'Stop a task following its issue',
      operationId: 'unlinkTaskExternal',
      description:
        'The task keeps what it reads now and is ours again; nothing changes on the platform. Requires `support.tasks` `handle` on this task.',
      responses: { '200': dataResponse(TaskDetail), ...refusals },
    }),
    apiValidator('param', TaskParams),
    async (c) => {
      const { taskId } = c.req.valid('param');
      // Unlinking asks nothing of the platform.
      try {
        await tracking().unlink(taskId, userIdOf(c));
      } catch (error) {
        throw externalError(error);
      }
      return c.json({ data: await view(c, taskId) });
    },
  );

  return routes;
}
