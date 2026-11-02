import { useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type LifecycleClient,
  LifecycleRequestError,
} from '@nocobase/lifecycle/react';
import { type ReactElement, useState } from 'react';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { TaskStatusBadge } from '../../badges.js';
import { statusOf } from '../../errors.js';
import type { AvailableTransition } from '../../tickets/types.js';
import { TASK_LIFECYCLE, type TaskDetail, type TaskState } from '../types.js';

const ORDER = ['complete', 'cancel', 'reopen', 'restore'];

/**
 * The status row (design §3.4): the status as a badge, focusable so a transition can hand focus to it, and the
 * transitions the lifecycle offers now as outline buttons. Cancel task is confirmed first (I2); the others fire at once.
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
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState<string>();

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
          title: task.title,
          status: t(`tasks.status.${target}`),
        }),
      });
      onChanged();
      // The pressed button goes away with the old status: focus lands on the status (guideline A6).
      const focusStatus = (): void =>
        document.getElementById('task-status')?.focus();
      requestAnimationFrame(focusStatus);
      // A confirmation closing hands focus back to its trigger, which is gone by then.
      window.setTimeout(() => {
        if (document.activeElement === document.body) focusStatus();
      }, 400);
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
  const cancel = transitions.find((item) => item.name === 'cancel');

  return (
    <div className='flex flex-col items-start gap-2 py-1'>
      <TaskStatusBadge id='task-status' tabIndex={-1} status={task.status} />
      {editable && transitions.length > 0 ? (
        <div className='flex flex-wrap items-center gap-2'>
          {transitions.map((transition) => {
            const button = (
              <Button
                variant='outline'
                size='sm'
                disabled={!transition.allowed}
                // Busy keeps the pressed button focusable (aria-disabled), so focus does not fall to the page.
                aria-disabled={busy !== null || undefined}
                onClick={() => {
                  if (busy) return;
                  if (transition.name === 'cancel') {
                    setConfirmError(undefined);
                    setConfirming(true);
                    return;
                  }
                  void fire(transition).then((message) => {
                    if (message)
                      toaster.show({ type: 'error', title: message });
                  });
                }}
              >
                {busy === transition.name ? (
                  <Spinner data-icon='inline-start' />
                ) : null}
                {t(`tasks.transitions.${transition.name}`)}
              </Button>
            );
            return transition.allowed ? (
              <span key={transition.name}>{button}</span>
            ) : (
              <Tooltip key={transition.name}>
                <TooltipTrigger render={<span tabIndex={0} />}>
                  {button}
                </TooltipTrigger>
                <TooltipContent>
                  {t('tasks.lifecycle.unavailable')}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      ) : null}
      {cancel ? (
        <AlertDialog
          open={confirming}
          onOpenChange={(open) => {
            if (!open && busy === null) setConfirming(false);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t('tasks.cancelConfirm.title', { title: task.title })}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t('tasks.cancelConfirm.description')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {confirmError ? (
              <p role='alert' className='text-sm text-destructive'>
                {confirmError}
              </p>
            ) : null}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy !== null}>
                {t('tasks.cancelConfirm.keep')}
              </AlertDialogCancel>
              <Button
                variant='destructive'
                disabled={busy !== null}
                onClick={() => {
                  void fire(cancel).then((message) => {
                    if (message) setConfirmError(message);
                    else setConfirming(false);
                  });
                }}
              >
                {busy === 'cancel' ? (
                  <Spinner data-icon='inline-start' />
                ) : null}
                {t('tasks.transitions.cancel')}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </div>
  );
}
