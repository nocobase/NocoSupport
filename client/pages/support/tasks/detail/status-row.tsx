import { useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type LifecycleClient,
  LifecycleRequestError,
} from '@nocobase/lifecycle/react';
import { type ReactElement, useState } from 'react';

import { Checkbox } from '#components/ui/checkbox';
import { Spinner } from '#components/ui/spinner';
import { cn } from 'cn';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { statusOf } from '../../errors.js';
import type { AvailableTransition } from '../../tickets/types.js';
import { TASK_CHECKBOX, TaskMark } from '../task-mark.js';
import { TASK_LIFECYCLE, type TaskDetail, type TaskState } from '../types.js';

const ORDER = ['complete', 'reopen'];

/**
 * The status row (design §3.4): the status as the lists' round mark and its words. For whoever may move the task the
 * mark is a checkbox that fires the transition the lifecycle offers now (complete or reopen) at once; it keeps the id
 * focus returns to after a transition.
 */
export function TaskStatusRow({
  task,
  editable,
  client,
  onChanged,
  onNotFound,
}: {
  readonly task: TaskDetail;
  readonly editable: boolean;
  readonly client: LifecycleClient;
  /** The transition went through, or the task moved on under it: read it again. */
  readonly onChanged: () => void;
  readonly onNotFound: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  const [busy, setBusy] = useState<string | null>(null);

  /** Fires a transition; resolves the failure message, or undefined once it went through. */
  async function fire(
    transition: AvailableTransition,
  ): Promise<string | undefined> {
    setBusy(transition.name);
    try {
      await client.fire(TASK_LIFECYCLE, task.id, transition.name, {
        input: {},
        expectVersion: task.version,
      });
      const target = (transition.to[0] ?? task.status) as TaskState;
      toaster.show({
        type: 'success',
        title: t('tasks.lifecycle.moved', {
          number: t('tasks.numberLabel', { number: task.number }),
          title: task.title,
          status: t(`tasks.status.${target}`),
        }),
      });
      onChanged();
      // The pressed button goes away with the old status: focus lands on the status (guideline A6).
      const focusStatus = (): void =>
        document.getElementById('task-status')?.focus();
      requestAnimationFrame(focusStatus);
      return undefined;
    } catch (error: unknown) {
      const status =
        error instanceof LifecycleRequestError ? error.status : statusOf(error);
      if (status === 404) {
        onNotFound();
        return undefined;
      }
      // A server failure (5xx) is not a refusal: it says try again rather than "cannot do this now".
      if (error instanceof LifecycleRequestError && (status ?? 0) < 500) {
        onChanged();
        return error.reason === 'CONFLICT' || status === 409
          ? t('support.saveError.changed')
          : t('tasks.lifecycle.unavailable');
      }
      return t('support.saveError.failed');
    } finally {
      setBusy(null);
    }
  }

  const transitions = [...task.available]
    .filter((item) => ORDER.includes(item.name))
    .sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name));

  // Done or not, ticked as in the lists and the page's header: the mark is the checkbox and its words its label, a
  // click on either moving the task the one way it can go now (complete, or reopen).
  const transition = editable ? transitions[0] : undefined;
  const label = t(`tasks.status.${task.status}`);
  if (!transition)
    return (
      <span
        id='task-status'
        tabIndex={-1}
        className='flex min-h-7 items-center gap-2 outline-none'
      >
        <TaskMark done={task.status === 'done'} />
        {label}
      </span>
    );
  const box = (
    <Checkbox
      id='task-status'
      className={cn(TASK_CHECKBOX, busy !== null && 'opacity-60')}
      checked={task.status === 'done'}
      disabled={!transition.allowed}
      // Busy keeps it focusable (aria-disabled), so focus does not fall to the page.
      aria-disabled={busy !== null || undefined}
      aria-label={t(`tasks.transitions.${transition.name}`)}
      onCheckedChange={() => {
        if (busy) return;
        void fire(transition).then((message) => {
          if (message) toaster.show({ type: 'error', title: message });
        });
      }}
    />
  );
  return (
    <div className='flex min-h-7 items-center gap-2'>
      {transition.allowed ? (
        box
      ) : (
        <Tooltip>
          <TooltipTrigger render={<span className='flex' tabIndex={0} />}>
            {box}
          </TooltipTrigger>
          <TooltipContent>{t('tasks.lifecycle.unavailable')}</TooltipContent>
        </Tooltip>
      )}
      <label
        htmlFor='task-status'
        className={cn(transition.allowed && 'cursor-pointer select-none')}
      >
        {label}
      </label>
      {busy !== null ? (
        <Spinner className='size-3.5 text-muted-foreground' />
      ) : null}
    </div>
  );
}
