import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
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

import { statusOf } from '../errors.js';

/**
 * Deleting a task from a list row, as its page deletes it: a confirmation, then `DELETE /tasks/:id`. A task already
 * gone counts as deleted; a refusal stays in the dialog. Open while `task` is set.
 */
export function DeleteTaskDialog({
  task,
  onClose,
  onDeleted,
}: {
  readonly task: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
  } | null;
  readonly onClose: () => void;
  readonly onDeleted: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  async function remove(): Promise<void> {
    if (!task) return;
    const number = t('tasks.numberLabel', { number: task.number });
    setBusy(true);
    setFailure(undefined);
    try {
      await api.request({
        path: `tasks/${encodeURIComponent(task.id)}`,
        method: 'DELETE',
      });
      toaster.show({
        type: 'success',
        title: t('tasks.deleted', { number, title: task.title }),
      });
      onDeleted();
    } catch (error: unknown) {
      const status = statusOf(error);
      if (status === 404) {
        toaster.show({
          type: 'success',
          title: t('tasks.alreadyDeleted', { number, title: task.title }),
        });
        onDeleted();
      } else
        setFailure(
          status === 403
            ? t('support.deleteError.forbidden')
            : t('tasks.error.deleteFailed'),
        );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog
      open={task !== null}
      onOpenChange={(open) => {
        if (!open && !busy) {
          setFailure(undefined);
          onClose();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {task ? t('tasks.delete.title', { title: task.title }) : null}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t('tasks.delete.description')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {failure ? (
          <p role='alert' className='text-sm text-destructive'>
            {failure}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>
            {t('actions.cancel')}
          </AlertDialogCancel>
          <Button
            variant='destructive'
            disabled={busy}
            onClick={() => void remove()}
          >
            {busy ? <Spinner data-icon='inline-start' /> : null}
            {t('support.actions.delete')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
