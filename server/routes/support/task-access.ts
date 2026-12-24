import type { AuthorizationContext } from '@nocobase/app-plugin-authorization/server';
import type { ApiError } from '@nocobase/app-server/router';
import type { DatabaseManager, RepositoryPolicy } from '@nocobase/db';

import { TASKS_RESOURCE } from '../../support/resources.js';
import { denied } from './ticket-access.js';
import { authorizeAction, notFound } from './shared.js';

export type TaskAction = 'view' | 'create' | 'handle' | 'delete';

/** The caller's policy on `tasks` for one business action, or undefined when it is denied. */
export async function taskPolicy(
  authz: AuthorizationContext,
  action: TaskAction,
): Promise<RepositoryPolicy | undefined> {
  const result = await authorizeAction(
    authz,
    { resource: TASKS_RESOURCE, action },
    ['tasks'],
  );
  return result.policies?.tasks;
}

/** What the caller may see of `tasks`: `view` or, without it, `handle`, so an owner or creator always reaches their own. */
export async function visibleTaskPolicy(
  authz: AuthorizationContext,
): Promise<RepositoryPolicy | undefined> {
  return (await taskPolicy(authz, 'view')) ?? taskPolicy(authz, 'handle');
}

/** Whether the caller sees this task, as its page decides it. */
export async function seesTask(
  database: DatabaseManager,
  authz: AuthorizationContext,
  taskId: string,
): Promise<boolean> {
  const policy = await visibleTaskPolicy(authz);
  return policy
    ? database
        .repository('tasks')
        .withPolicy(policy)
        .exists({ filter: { id: taskId } })
    : false;
}

/** Whether `action` reaches this task under the caller's grants and their data scope. */
export async function reachesTask(
  database: DatabaseManager,
  authz: AuthorizationContext,
  action: TaskAction,
  taskId: string,
): Promise<boolean> {
  const policy = await taskPolicy(authz, action);
  if (!policy) return false;
  return database
    .repository('tasks')
    .withPolicy(policy)
    .exists({ filter: { id: taskId } });
}

export const taskNotFound = (id: string): ApiError =>
  notFound('TASK_NOT_FOUND', `Task ${id} was not found.`);

export const taskHandleDenied = (): ApiError =>
  denied(
    'TASK_HANDLE_DENIED',
    'Handling this task is not allowed: you neither own nor created it.',
  );

/** How many tasks linked to the ticket, or to any ticket of the company, the caller may view; null without `view`. */
export async function linkedTaskCount(
  database: DatabaseManager,
  authz: AuthorizationContext,
  to: { ticketId: string } | { companyId: string },
): Promise<number | null> {
  const policy = await taskPolicy(authz, 'view');
  if (!policy) return null;
  return database
    .repository('tasks')
    .withPolicy(policy)
    .count({
      filter: (f) =>
        f
          .relation('ticketLinks')
          .some((link) =>
            'ticketId' in to
              ? link.string('ticketId').eq(to.ticketId)
              : link
                  .relation('ticket')
                  .some((ticket) =>
                    ticket.string('companyId').eq(to.companyId),
                  ),
          ),
    });
}
