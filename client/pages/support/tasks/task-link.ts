import type { To } from 'react-router';

import type { TaskExternal } from './types.js';

/** What a link to a task opens: a task that follows an issue opens the issue, in a tab of its own; any other, its page. */
export function taskLinkProps(
  task: { readonly external?: TaskExternal | null },
  to: To,
): { readonly to: To; readonly target?: '_blank'; readonly rel?: string } {
  // A task on GitHub has no page here: GitHub shows what it says, and its owner and due time are set in a dialog.
  return task.external
    ? { to: task.external.url, target: '_blank', rel: 'noreferrer noopener' }
    : { to };
}

/** Location state that opens a task's route as the dialog of a task on GitHub before the task has loaded. */
export const EXTERNAL_TASK_STATE = { externalTask: true } as const;
