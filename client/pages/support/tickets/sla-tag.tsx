import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';

import { SlaBadge } from '../badges.js';
import { type LiveSummarySla, lastHourClock } from './detail/live-sla.js';
import { useTicketFormat } from './format.js';
import type { SlaStatus, TicketSummary } from './types.js';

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
 * A ticket's SLA as a tag, the same wherever it is shown: the time left while it runs in words (`2h 47m`), as a clock
 * counting the seconds in its last hour at risk, where the wall clock tells it; how far overdue once past it; anything
 * else as its status.
 */
export function TicketSlaTag({
  sla,
  size,
  rough,
}: {
  readonly sla: LiveSummarySla;
  readonly size?: 'sm';
  /** Only the largest unit (`9d`, not `9d 1h`), where a row has little room; its details say it exactly. */
  readonly rough?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const words = rough ? format.roughDuration : format.duration;
  const left = sla.remainingMinutes;
  if (sla.status === 'breached' && left !== null && left < 0)
    return (
      <StatusBadge tone='danger' size={size} className='tabular-nums'>
        {t('tickets.sla.overdue', {
          // In words, not as a clock: `01:09` reads as seconds, as the countdown just before it did.
          duration: words(-left),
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
          (atRisk ? lastHourClock(sla.secondsLeft) : null) ??
          words(Math.max(0, left)),
      })}
    </StatusBadge>
  );
}

/**
 * A done ticket's SLA result, the same wherever it is shown. `named` says it is the SLA's, where no heading or column
 * around it does.
 */
export function SlaResultTag({
  status,
  named,
  size,
}: {
  readonly status: SlaStatus;
  readonly named?: boolean;
  readonly size?: 'sm';
}): ReactElement {
  const { t } = useTranslation();
  const missed = status === 'breached';
  return (
    <StatusBadge tone={missed ? 'danger' : 'success'} size={size}>
      {missed
        ? t(named ? 'tickets.sla.headerMissed' : 'tickets.sla.result.missed')
        : t(named ? 'tickets.sla.headerMet' : 'tickets.sla.result.met')}
    </StatusBadge>
  );
}

/** The tag of a row of a list, with the details the row knows: the timer that comes due first. */
export function SummarySlaTag({
  read,
  sla,
  size,
  rough,
}: {
  readonly read: TicketSummary['sla'];
  readonly sla: LiveSummarySla;
  readonly size?: 'sm';
  readonly rough?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const left = sla.remainingMinutes;
  const lines: string[] = [];
  if (left !== null)
    lines.push(
      left >= 0
        ? t('tickets.sla.remaining', {
            duration:
              (sla.status === 'warning'
                ? lastHourClock(sla.secondsLeft)
                : null) ?? format.duration(left),
          })
        : t('tickets.sla.overdue', { duration: format.duration(-left) }),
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
      <TicketSlaTag sla={sla} size={size} rough={rough} />
    </SlaDetails>
  );
}
