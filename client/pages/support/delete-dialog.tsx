import { useApiClient, useSubmission, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, type RefObject, useRef, useState } from 'react';

import { SessionExpiredAlert } from '#components/session-expired-alert';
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
import { Spinner } from '#components/ui/spinner';

import { isUncertain, reasonOf, statusOf } from './errors.js';

export interface DeleteTarget {
  readonly name: string;
  /** The DELETE path, such as `companies/12`. */
  readonly path: string;
  /** Sends an operation key, for a delete the server records as one operation, such as a note's. */
  readonly operationKey?: boolean;
}

export interface DeleteDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /** Kept by the parent after closing, so the title does not go blank during the exit animation. */
  readonly target: DeleteTarget | null | undefined;
  readonly title: (name: string) => string;
  readonly description: string;
  readonly success: (name: string) => string;
  /** The confirming button, when the record goes in another way than a delete, such as a disconnection. */
  readonly actionLabel?: string;
  /**
   * The explanations of the reasons the server refuses a delete with for good, such as `COMPANY_IN_USE`: the dialog
   * shows it and keeps only "Cancel".
   */
  readonly refusals?: Readonly<Record<string, string>>;
  /** Called when the delete succeeded, or the record was already gone (404). The parent closes and refreshes. */
  readonly onDeleted: () => void;
  /** Reads the list again after an uncertain answer, without replaying the delete. */
  readonly onUncertain: () => void;
  /** Where focus goes after the delete: the element that opened the dialog usually leaves with the record (A6). */
  readonly deletedFocusRef?: RefObject<HTMLElement | null>;
}

type Failure =
  | { readonly kind: 'sessionExpired' }
  | { readonly kind: 'final'; readonly message: string }
  | { readonly kind: 'retry'; readonly message: string };

/** Every delete's confirmation (design §6 "Delete"): names the record, states the consequence, and explains a refusal. */
export function DeleteDialog({
  open,
  onOpenChange,
  target,
  title,
  description,
  success,
  actionLabel,
  refusals = {},
  onDeleted,
  onUncertain,
  deletedFocusRef,
}: DeleteDialogProps): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure>();
  const deletedRef = useRef(false);
  // The operation key of a delete that asks for one, kept across a retry of the same delete.
  const submission = useSubmission({ scope: `delete:${target?.path ?? ''}` });

  async function confirm(current: DeleteTarget): Promise<void> {
    setPending(true);
    setFailure(undefined);
    try {
      if (current.operationKey)
        await submission.run({ path: current.path }, (key) =>
          api.request({
            path: current.path,
            method: 'DELETE',
            headers: { 'Idempotency-Key': key },
          }),
        );
      else await api.request({ path: current.path, method: 'DELETE' });
      toaster.show({ type: 'success', title: success(current.name) });
    } catch (error: unknown) {
      const status = statusOf(error);
      if (status !== 404) {
        if (isUncertain(error)) onUncertain();
        const reason = reasonOf(error);
        const refusal = reason ? refusals[reason] : undefined;
        setFailure(
          status === 401
            ? { kind: 'sessionExpired' }
            : refusal
              ? { kind: 'final', message: refusal }
              : status === 403
                ? { kind: 'final', message: t('support.deleteError.forbidden') }
                : { kind: 'retry', message: t('support.deleteError.failed') },
        );
        setPending(false);
        return;
      }
      // Someone else deleted it already: what the user wanted has happened, so say so and carry on (guideline R3).
      toaster.show({ type: 'info', title: t('support.error.notFound') });
    }
    setPending(false);
    deletedRef.current = true;
    onDeleted();
  }

  const final = failure !== undefined && failure.kind !== 'retry';
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // No closing while the delete runs; Esc and Cancel land here.
        if (!next && pending) return;
        if (!next) setFailure(undefined);
        onOpenChange(next);
      }}
    >
      <AlertDialogContent
        finalFocus={() => {
          const element = deletedRef.current ? deletedFocusRef?.current : null;
          deletedRef.current = false;
          return element ?? true;
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title(target?.name ?? '')}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {failure?.kind === 'sessionExpired' ? (
          <SessionExpiredAlert />
        ) : failure ? (
          <p role='alert' className='text-sm text-destructive'>
            {failure.message}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>
            {t('actions.cancel')}
          </AlertDialogCancel>
          {/* A refusal a retry cannot change keeps only "Cancel" (design §6). */}
          {final ? null : (
            <AlertDialogAction
              variant='destructive'
              disabled={pending}
              onClick={() => {
                if (target) void confirm(target);
              }}
            >
              {pending ? <Spinner data-icon='inline-start' /> : null}
              {actionLabel ?? t('support.actions.delete')}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
