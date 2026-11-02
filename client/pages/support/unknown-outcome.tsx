import { useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';

import type {
  CheckResult,
  OriginalAttempt,
  PendingOutcome,
} from './use-pending-outcome.js';

/**
 * The explanation and the ways out while a submission's result is unknown: Send again (the exact original, same key),
 * a check against the authoritative record, and — once the check did not find it — discarding it. Renders nothing
 * while the result is known.
 */
export function UnknownOutcome<I>({
  outcome,
  onResend,
  check,
  onReleased,
}: {
  readonly outcome: PendingOutcome<I>;
  /** Sends `outcome.original` again through the form's normal path. */
  readonly onResend: (original: I) => void;
  /**
   * Reads the authoritative record (and refreshes what the page shows). With the original attempt it says whether it
   * is there; when it cannot tell (`unclear`, or no original after a reload) the person looks and decides.
   */
  readonly check: (
    original: OriginalAttempt<I> | undefined,
  ) => Promise<CheckResult>;
  /** After the operation was released: `committed` when it was found or the person says it is there. */
  readonly onReleased?: (outcome: 'committed' | 'not-committed') => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const toaster = useToaster();
  const [phase, setPhase] = useState<
    'idle' | 'checking' | 'notFound' | 'manual' | 'checkFailed'
  >('idle');
  // A new unknown result starts from the explanation again (React's "adjust state on a prop change" pattern).
  const [shown, setShown] = useState(outcome.unknown);
  if (shown !== outcome.unknown) {
    setShown(outcome.unknown);
    setPhase('idle');
  }
  if (!outcome.unknown) return null;
  const { original } = outcome;
  const busy = phase === 'checking' || outcome.submission.submitting;

  function finish(result: 'committed' | 'not-committed'): void {
    outcome.release(result);
    setPhase('idle');
    onReleased?.(result);
  }

  async function runCheck(): Promise<void> {
    setPhase('checking');
    try {
      const found = await check(original);
      if (found === 'found') {
        toaster.show({
          type: 'info',
          title: t('support.unknownOutcome.found'),
        });
        finish('committed');
      } else setPhase(found === 'notFound' && original ? 'notFound' : 'manual');
    } catch {
      setPhase('checkFailed');
    }
  }

  // Checked, and either not found or left to the person: discarding is offered from here on.
  const settled = phase === 'notFound' || phase === 'manual';
  const message =
    phase === 'notFound'
      ? t('support.unknownOutcome.notFound')
      : phase === 'manual'
        ? t('support.unknownOutcome.manual')
        : t('support.unknownOutcome.message');
  return (
    <Alert>
      <AlertDescription className='flex flex-col gap-3'>
        <p>
          {message}
          {outcome.blocked && !settled
            ? ` ${t('support.unknownOutcome.blocked')}`
            : ''}
        </p>
        {phase === 'checkFailed' ? (
          <p className='text-destructive'>
            {t('support.unknownOutcome.checkFailed')}
          </p>
        ) : null}
        <div className='flex flex-wrap gap-2'>
          {original ? (
            <Button
              size='sm'
              // Outline: the form's own submit stays the one primary action (L2).
              variant='outline'
              disabled={busy}
              focusableWhenDisabled
              onClick={() => onResend(original.input)}
            >
              {outcome.submission.submitting ? (
                <Spinner data-icon='inline-start' />
              ) : null}
              {t('support.unknownOutcome.resend')}
            </Button>
          ) : null}
          {settled ? (
            <>
              {phase === 'manual' ? (
                <Button
                  size='sm'
                  variant='outline'
                  disabled={busy}
                  onClick={() => finish('committed')}
                >
                  {t('support.unknownOutcome.alreadyThere')}
                </Button>
              ) : null}
              <Button
                size='sm'
                variant='outline'
                disabled={busy}
                onClick={() => finish('not-committed')}
              >
                {t('support.unknownOutcome.discard')}
              </Button>
            </>
          ) : (
            <Button
              size='sm'
              variant='outline'
              disabled={busy}
              focusableWhenDisabled
              onClick={() => void runCheck()}
            >
              {phase === 'checking' ? (
                <Spinner data-icon='inline-start' />
              ) : null}
              {t('support.unknownOutcome.check')}
            </Button>
          )}
        </div>
      </AlertDescription>
    </Alert>
  );
}
