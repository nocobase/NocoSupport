import { createUuid, useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState } from 'react';

import { statusOf } from '../errors.js';
import type { TaskSummary } from './types.js';

/**
 * Done, or back to not done, from a task's checkbox: the toast says which and offers to undo it. `settled` runs
 * whichever way it went, as what is on screen may be out of date either way.
 */
export function useToggleTask({
  changed,
  settled,
}: {
  /** It moved. */
  readonly changed?: () => void;
  readonly settled: () => void;
}): {
  /** The task being moved, one at a time. */
  readonly toggling: string | null;
  readonly toggle: (
    task: Pick<TaskSummary, 'id' | 'number' | 'title' | 'status'>,
  ) => void;
} {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [toggling, setToggling] = useState<string | null>(null);

  async function run(
    task: Pick<TaskSummary, 'id' | 'number' | 'title' | 'status'>,
  ): Promise<void> {
    if (toggling) return;
    const done = task.status === 'done';
    const key = createUuid();
    setToggling(task.id);
    try {
      await api.request({
        path: `lifecycles/tasks/${encodeURIComponent(task.id)}/fire`,
        method: 'POST',
        headers: { 'Idempotency-Key': key },
        json: {
          transition: done ? 'reopen' : 'complete',
          input: {},
          requestId: key,
        },
      });
      // The task leaves the list it was ticked in, so the toast is where a wrong tick is taken back.
      const toast: string = toaster.show({
        type: 'success',
        title: t('tasks.lifecycle.moved', {
          number: t('tasks.numberLabel', { number: task.number }),
          title: task.title,
          status: t(`tasks.status.${done ? 'todo' : 'done'}`),
        }),
        action: {
          label: t('tasks.lifecycle.undo'),
          onClick: () => {
            toaster.close(toast);
            void run({ ...task, status: done ? 'todo' : 'done' });
          },
        },
      });
      changed?.();
    } catch (error: unknown) {
      toaster.show({
        type: 'error',
        title:
          (statusOf(error) ?? 500) < 500
            ? t('tasks.lifecycle.unavailable')
            : t('support.saveError.failed'),
      });
    } finally {
      setToggling(null);
      settled();
    }
  }

  return { toggling, toggle: (task) => void run(task) };
}
