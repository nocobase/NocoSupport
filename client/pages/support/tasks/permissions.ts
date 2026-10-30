import { useCan } from '@nocobase/app-plugin-authorization/client';

/** Whether the viewer may see My tickets → Tasks: task `view`, or `handle` on their own (design §2.4). */
export function useMyTasksAllowed(): {
  readonly allowed: boolean;
  readonly pending: boolean;
} {
  const view = useCan({
    resource: { type: 'composite', id: 'support.tasks' },
    action: 'view',
  });
  const handle = useCan({
    resource: { type: 'composite', id: 'support.tasks' },
    action: 'handle',
  });
  return {
    allowed: view.can || handle.can,
    pending: view.isPending || handle.isPending,
  };
}
