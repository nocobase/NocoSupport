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
 * Why a mail is in its list, as a tag: why it waits, or why it was ignored. The automatic filter's short tag says on
 * hover what it sets aside, since one reason covers several rules.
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
  if (mail.reason !== 'MAIL_FILTERED')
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
            aria-label={`${label} · ${t('mail.filteredHint')}`}
          />
        }
      >
        <span className='truncate'>{label}</span>
      </TooltipTrigger>
      <TooltipContent className='max-w-xs text-left'>
        {t('mail.filteredHint')}
      </TooltipContent>
    </Tooltip>
  );
}
