import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';
import { Badge } from '#components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { TagBadge } from '../badges.js';
import { useLiveSummarySla } from './detail/live-sla.js';
import { TicketSlaTag } from './sla-tag.js';
import type { TagRef, TicketSummary } from './types.js';

export function SlaCell({
  sla: read,
  paused,
  duration,
}: {
  readonly sla: TicketSummary['sla'];
  /** Whether the ticket is paused: with no timer left running, that is where its SLA stands. */
  readonly paused: boolean;
  readonly duration: (minutes: number) => string;
}): ReactElement {
  const { t } = useTranslation();
  const sla = useLiveSummarySla(read);
  if (sla.status === 'none')
    return <span className='text-muted-foreground'>—</span>;
  if (paused && sla.status !== 'breached' && sla.remainingMinutes === null)
    return (
      <StatusBadge tone='neutral'>{t('tickets.sla.headerPaused')}</StatusBadge>
    );
  const left = sla.remainingMinutes;
  return (
    <div className='flex items-center gap-2 whitespace-nowrap'>
      <TicketSlaTag sla={sla} />
      {/* The tag says the time left; how far overdue it does not. */}
      {sla.status === 'breached' && left !== null && left < 0 ? (
        <span className='text-muted-foreground'>
          {t('tickets.sla.overdue', { duration: duration(-left) })}
        </span>
      ) : null}
    </div>
  );
}

/** Up to two tags, then "+N": a focusable trigger naming the rest (guidelines T1.11, A1). */
export function TagsCell({
  tags,
}: {
  readonly tags: readonly TagRef[];
}): ReactElement {
  const { t } = useTranslation();
  if (tags.length === 0)
    return <span className='text-muted-foreground'>—</span>;
  const shown = tags.slice(0, 2);
  const rest = tags.slice(2);
  const names = rest
    .map((tag) => tag.name)
    .join(t('tickets.activity.separator'));
  return (
    <div className='flex items-center gap-1'>
      {shown.map((tag) => (
        <TagBadge key={tag.id} tag={tag} />
      ))}
      {rest.length > 0 ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <Badge
                variant='secondary'
                tabIndex={0}
                aria-label={t('tickets.moreTags', {
                  count: rest.length,
                  names,
                })}
              />
            }
          >
            +{rest.length}
          </TooltipTrigger>
          <TooltipContent>{names}</TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
}
