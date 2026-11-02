import { useListData } from '#hooks/use-list-data';

import type { ListBody } from '../types.js';
import type { TaskSummary } from './types.js';

/**
 * Whether an empty page under the default To do filter means "no tasks at all" (design §3.2.1): asked only then, with
 * one row of the same view in every status. `undefined` while it is not needed or still loading.
 */
export function useAnyTask({
  base,
  needed,
}: {
  /** The list's own query without status, filters, sort or page (`view=mine`, `companyId=…`). */
  readonly base: string;
  readonly needed: boolean;
}): {
  readonly any: boolean | undefined;
  readonly error: unknown;
  readonly reload: () => void;
} {
  const request = useListData<ListBody<TaskSummary>>(
    `tasks?${base}&status=all&pageSize=1`,
    { active: needed },
  );
  if (!needed)
    return { any: undefined, error: undefined, reload: request.reload };
  return {
    any:
      request.loading || request.error || !request.data
        ? undefined
        : request.data.meta.total > 0,
    error: request.loading ? undefined : request.error,
    reload: request.reload,
  };
}
