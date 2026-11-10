import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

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

/**
 * Asks before a task and a ticket stop being linked, from either side: both stay, only the link goes. Closing it
 * returns focus to what opened it; confirming hands over to the caller, which unlinks and moves focus on.
 */
export function UnlinkConfirm({
  title,
  onConfirm,
  onCancel,
}: {
  /** What is unlinked, as a question; null while nothing is asked. */
  readonly title: string | null;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <AlertDialog
      open={title !== null}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('tasks.unlinkConfirm.description')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('tasks.unlinkConfirm.keep')}</AlertDialogCancel>
          <Button onClick={onConfirm}>
            {t('tasks.unlinkConfirm.confirm')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
