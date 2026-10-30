import { useTranslation } from '@nocobase/i18n/client';
import { AlertCircleIcon } from 'lucide-react';
import type { ReactElement, ReactNode, Ref } from 'react';

import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertAction, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';

import { statusOf } from './errors.js';

export interface LoadErrorProps {
  readonly error: unknown;
  /** Loads again; offered only where a retry can help (guideline S4). */
  readonly onRetry: () => void;
  /** Overrides the status, such as a record an edit found gone after it loaded. */
  readonly notFound?: boolean;
  /** The next step after "does not exist": "Back" on a page, "Close" in an overlay (guideline R3). */
  readonly notFoundAction?: ReactNode;
  /** The words for a missing record, such as "This ticket does not exist…"; the generic sentence otherwise. */
  readonly notFoundMessage?: string;
  readonly ref?: Ref<HTMLDivElement>;
}

/**
 * A failed load, by status (design §5): 401 offers to sign in again, 403 and 404 explain without a retry, and
 * everything else, a network failure or a 5xx, offers "Retry".
 */
export function LoadError({
  error,
  onRetry,
  notFound = false,
  notFoundAction,
  notFoundMessage,
  ref,
}: LoadErrorProps): ReactElement {
  const { t } = useTranslation();
  const status = notFound ? 404 : statusOf(error);
  if (status === 401) return <SessionExpiredAlert />;
  let message: string;
  let action: ReactNode = null;
  if (status === 403) {
    message = t('support.error.forbidden');
  } else if (status === 404) {
    message = notFoundMessage ?? t('support.error.notFound');
    action = notFoundAction ?? null;
  } else {
    message = t('support.error.requestFailed');
    action = (
      <Button variant='outline' size='sm' onClick={onRetry}>
        {t('status.retry')}
      </Button>
    );
  }
  return (
    <Alert ref={ref} tabIndex={-1} variant='destructive'>
      <AlertCircleIcon />
      <AlertDescription>{message}</AlertDescription>
      {action ? <AlertAction>{action}</AlertAction> : null}
    </Alert>
  );
}
