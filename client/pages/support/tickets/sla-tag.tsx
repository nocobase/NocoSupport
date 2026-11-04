import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';

import { SlaBadge } from '../badges.js';
import { type LiveSummarySla, secondsClock } from './detail/live-sla.js';
import { useTicketFormat } from './format.js';

/**
 * A ticket's SLA as a tag, the same wherever it is shown: the time left while it runs, by the second once at risk where
 * the wall clock tells it; anything else as its status.
 */
export function TicketSlaTag({
  sla,
  size,
  title,
}: {
  readonly sla: LiveSummarySla;
  readonly size?: 'sm';
  /** Which timer it is about, where that is known. */
  readonly title?: string;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const left = sla.remainingMinutes;
  if ((sla.status !== 'warning' && sla.status !== 'ok') || left === null)
    return <SlaBadge status={sla.status} size={size} />;
  const atRisk = sla.status === 'warning';
  return (
    <StatusBadge
      tone={atRisk ? 'warning' : 'success'}
      size={size}
      className='tabular-nums'
      title={title}
    >
      {t('tickets.sla.remaining', {
        duration:
          atRisk && sla.secondsLeft !== null
            ? secondsClock(Math.max(0, sla.secondsLeft))
            : format.duration(Math.max(0, left)),
      })}
    </StatusBadge>
  );
}
