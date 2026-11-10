import { useApiClient } from '@nocobase/app-client';
import { useEffect, useRef } from 'react';

import type { TaskDetail } from '../types.js';

/**
 * Once a task that follows an issue is open, reads that issue again on its platform (`POST tasks/:id/externalRefresh`),
 * so what shows is what the platform says now rather than as of the last scheduled read, minutes ago without a webhook.
 * Once per opened task; a failure leaves the task as it reads, for the schedule to bring.
 */
export function useExternalRefresh(
  task: TaskDetail | undefined,
  onRead: (task: TaskDetail) => void,
): void {
  const api = useApiClient();
  const askedRef = useRef<string | null>(null);
  const taskId = task?.id;
  const follows = Boolean(task?.external);
  // Whether the page is still there when the answer comes. Not an abort: React runs effects twice in development,
  // and the request this guard keeps from being sent twice must survive the first run's cleanup.
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  useEffect(() => {
    if (!taskId || !follows || askedRef.current === taskId) return;
    askedRef.current = taskId;
    api
      .request<{ data: TaskDetail }>({
        path: `tasks/${encodeURIComponent(taskId)}/externalRefresh`,
        method: 'POST',
      })
      .then(
        ({ data }) => {
          if (mountedRef.current) onRead(data);
        },
        () => undefined,
      );
  }, [api, taskId, follows, onRead]);
}
