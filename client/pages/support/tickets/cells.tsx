import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { Badge } from '#components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { SlaBadge, TagBadge } from '../badges.js';
import type { TagRef, TicketSummary } from './types.js';

export function SlaCell({
  sla,
  now,
  duration,
}: {
  readonly sla: TicketSummary['sla'];
  readonly now: number;
  readonly duration: (minutes: number) => string;
}): ReactElement {
  const { t } = useTranslation();
  if (sla.status === 'none')
    return <span className='text-muted-foreground'>—</span>;
  const left = sla.dueAt
    ? Math.round((new Date(sla.dueAt).getTime() - now) / 60_000)
    : null;
  return (
    <div className='flex items-center gap-2 whitespace-nowrap'>
      <SlaBadge status={sla.status} />
      {left === null ? null : (
        <span className='text-muted-foreground'>
          {left >= 0
            ? t('tickets.sla.remaining', { duration: duration(left) })
            : t('tickets.sla.overdue', { duration: duration(-left) })}
        </span>
      )}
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
