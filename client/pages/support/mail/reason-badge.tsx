import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { cn } from 'cn';

import type { PendingMail } from './types.js';
import { ignoredReason, useMailReason } from './use-mail-reason.js';

/**
 * Why a mail is in its list, as a tag: why it waits, or why it was ignored. The automatic filter's and the ignored
 * senders' short tags say on hover what set the mail aside; a failure's, what is tried next and what to do; a conflict's, which tickets disagree; a lost thread's, what it replies to that is not here.
 */
export function MailReasonBadge({
  mail,
  className,
}: {
  readonly mail: Pick<PendingMail, 'state' | 'reason'>;
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  const mailReason = useMailReason();
  const label = ignoredReason(mail, mailReason, t);
  const tone = mail.state === 'ignored' ? 'neutral' : 'warning';
  const hint =
    mail.reason === 'MAIL_FILTERED'
      ? t('mail.filteredHint')
      : mail.reason === 'MAIL_SENDER_IGNORED'
        ? t('mail.senderIgnoredHint')
        : mail.reason === 'MAIL_PROCESSING_FAILED'
          ? t('mail.processingFailedHint')
          : mail.reason === 'MAIL_THREAD_CONFLICT'
            ? t('mail.threadConflictHint')
            : mail.reason === 'MAIL_THREAD_NOT_FOUND'
              ? t('mail.threadNotFoundHint')
              : null;
  if (!hint)
    return (
      <StatusBadge
        tone={tone}
        className={cn('max-w-full', className)}
        title={label}
      >
        <span className='truncate'>{label}</span>
      </StatusBadge>
    );
  return (
    <Tooltip>
      <TooltipTrigger
        // It stays a `badge`, so the application's badge shape applies, as on every other badge; above a row's link,
        // so the pointer reaches it.
        data-slot='badge'
        render={
          <StatusBadge
            tone={tone}
            className={cn('relative z-10 max-w-full', className)}
            aria-label={`${label} · ${hint}`}
          />
        }
      >
        <span className='truncate'>{label}</span>
      </TooltipTrigger>
      <TooltipContent className='max-w-xs text-left'>{hint}</TooltipContent>
    </Tooltip>
  );
}
