import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import type { DiscardGuard } from './use-discard-guard.js';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';

export function DiscardDialog({
  open,
  onAnswer,
  title,
  description,
}: DiscardGuard['dialog'] & {
  readonly title: string;
  readonly description: string;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onAnswer(false);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('supportEdit.keepEditing')}</AlertDialogCancel>
          <AlertDialogAction
            variant='destructive'
            onClick={() => onAnswer(true)}
          >
            {t('supportEdit.discard')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
