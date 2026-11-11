import type { To } from 'react-router';

import type { TaskExternal } from './types.js';

/** Location state that opens a task's route as the dialog of a task on another platform before the task has loaded. */
export const EXTERNAL_TASK_STATE = { externalTask: true } as const;

/**
 * What a link to a task opens: its route, here. A task that follows an issue has no page of its own, so its route is a
 * dialog, which the state shows while the task loads; the issue itself opens from the dialog or the row's menu.
 */
export function taskLinkProps(
  task: { readonly external?: TaskExternal | null },
  to: To,
): { readonly to: To; readonly state?: typeof EXTERNAL_TASK_STATE } {
  return task.external ? { to, state: EXTERNAL_TASK_STATE } : { to };
}
