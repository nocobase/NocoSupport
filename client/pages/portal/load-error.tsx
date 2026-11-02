import { useTranslation } from '@nocobase/i18n/client';
import { AlertCircleIcon } from 'lucide-react';
import type { ReactElement, ReactNode, Ref } from 'react';

import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertAction, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';

import { statusOf } from '../support/errors.js';

/**
 * A failed portal load in the customer's words (portal design §1): the staff `LoadError` asks for an administrator,
 * which a customer cannot act on. 401 offers to sign in again; 404 says "not there or not yours" with the next step;
 * anything else says to check the connection, with Retry.
 */
export function PortalLoadError({
  error,
  onRetry,
  notFound = false,
  notFoundMessage,
  notFoundAction,
  ref,
}: {
  readonly error: unknown;
  readonly onRetry: () => void;
  readonly notFound?: boolean;
  readonly notFoundMessage?: string;
  readonly notFoundAction?: ReactNode;
  readonly ref?: Ref<HTMLDivElement>;
}): ReactElement {
  const { t } = useTranslation();
  const status = notFound ? 404 : statusOf(error);
  if (status === 401) return <SessionExpiredAlert />;
  const missing = status === 404;
  return (
    <Alert ref={ref} tabIndex={-1} variant='destructive'>
      <AlertCircleIcon />
      <AlertDescription>
        {missing
          ? (notFoundMessage ?? t('portal.ticket.notFound'))
          : t('portal.loadFailed')}
      </AlertDescription>
      <AlertAction>
        {missing ? (
          notFoundAction
        ) : (
          <Button variant='outline' size='sm' onClick={onRetry}>
            {t('portal.retry')}
          </Button>
        )}
      </AlertAction>
    </Alert>
  );
}
