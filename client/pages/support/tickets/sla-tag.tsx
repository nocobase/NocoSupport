import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { SlaBadge } from '../badges.js';
import {
  type DayLabel,
  hoursMinutes,
  type LiveSummarySla,
  secondsClock,
} from './detail/live-sla.js';
import { useTicketFormat } from './format.js';
import type { TicketSummary } from './types.js';

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1440;

/** One timer in a tag's details: which, and how it stands. */
export interface SlaDetail {
  readonly label: string | null;
  readonly lines: readonly string[];
}

/** A tag saying more on hover, without a tab stop of its own: the SLA card says the same to the keyboard. */
export function SlaDetails({
  details,
  children,
}: {
  readonly details: readonly SlaDetail[];
  readonly children: ReactElement;
}): ReactElement {
  if (details.length === 0) return children;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className='inline-flex' />}>
        {children}
      </TooltipTrigger>
      <TooltipContent className='max-w-none whitespace-nowrap'>
        {/* Two columns, so the values start at the same place whatever the labels' widths. */}
        <dl className='grid grid-cols-[auto_auto] gap-x-2 gap-y-1 tabular-nums'>
          {details.map((detail) => (
            <div key={detail.label ?? ''} className='contents'>
              {detail.label ? (
                <dt className='font-medium'>{detail.label}</dt>
              ) : null}
              <dd className={detail.label ? undefined : 'col-span-2'}>
                {detail.lines.join(' · ')}
              </dd>
            </div>
          ))}
        </dl>
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * A ticket's SLA as a tag, the same wherever it is shown: the time left while it runs, by the second once at risk where
 * the wall clock tells it; how far overdue once past it; anything else as its status.
 */
export function TicketSlaTag({
  sla,
  size,
}: {
  readonly sla: LiveSummarySla;
  readonly size?: 'sm';
}): ReactElement {
  const { t } = useTranslation();
  const dayLabel: DayLabel = (count) => t('services.duration.days', { count });
  const left = sla.remainingMinutes;
  if (sla.status === 'breached' && left !== null && left < 0)
    return (
      <StatusBadge tone='danger' size={size} className='tabular-nums'>
        {t('tickets.sla.overdue', {
          // Past a day the exact time no longer matters: the details on hover have it. Within the hour, in words:
          // `00:47` is 47 seconds on the countdown just before it.
          duration:
            -left >= MINUTES_PER_DAY
              ? dayLabel(Math.floor(-left / MINUTES_PER_DAY))
              : -left < MINUTES_PER_HOUR
                ? t('services.duration.minutes', { count: -left })
                : hoursMinutes(-left, dayLabel),
        })}
      </StatusBadge>
    );
  if ((sla.status !== 'warning' && sla.status !== 'ok') || left === null)
    return <SlaBadge status={sla.status} size={size} />;
  const atRisk = sla.status === 'warning';
  return (
    <StatusBadge
      tone={atRisk ? 'warning' : 'success'}
      size={size}
      className='tabular-nums'
    >
      {t('tickets.sla.remaining', {
        duration:
          atRisk && sla.secondsLeft !== null
            ? secondsClock(Math.max(0, sla.secondsLeft), dayLabel)
            : hoursMinutes(Math.max(0, left), dayLabel),
      })}
    </StatusBadge>
  );
}

/** The tag of a row of a list, with the details the row knows: the timer that comes due first. */
export function SummarySlaTag({
  read,
  sla,
  size,
}: {
  readonly read: TicketSummary['sla'];
  readonly sla: LiveSummarySla;
  readonly size?: 'sm';
}): ReactElement {
  const { t } = useTranslation();
  const dayLabel: DayLabel = (count) => t('services.duration.days', { count });
  const format = useTicketFormat();
  const left = sla.remainingMinutes;
  const lines: string[] = [];
  if (left !== null)
    lines.push(
      left >= 0
        ? t('tickets.sla.remaining', {
            duration:
              sla.status === 'warning' && sla.secondsLeft !== null
                ? secondsClock(Math.max(0, sla.secondsLeft), dayLabel)
                : format.duration(left),
          })
        : t('tickets.sla.overdue', { duration: format.exactDuration(-left) }),
    );
  if (read.dueAt)
    lines.push(t('tickets.sla.dueAt', { time: format.dateTime(read.dueAt) }));
  return (
    <SlaDetails
      details={
        lines.length > 0
          ? [
              {
                label: read.kind ? t(`services.kind.${read.kind}`) : null,
                lines,
              },
            ]
          : []
      }
    >
      <TicketSlaTag sla={sla} size={size} />
    </SlaDetails>
  );
}
