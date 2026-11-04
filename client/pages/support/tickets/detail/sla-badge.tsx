import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useState } from 'react';

import { StatusBadge } from '#components/status-badge';

import { SlaBadge } from '../../badges.js';
import { useTicketFormat } from '../format.js';
import { SLA_KINDS, type Sla, type SlaKind } from '../types.js';

interface NextTimer {
  readonly kind: SlaKind;
  readonly remaining: number;
  readonly dueAt: string | null;
}

/** The timer still running that comes due first, the most overdue when several have passed. */
function nextTimer(sla: Sla): NextTimer | undefined {
  let next: NextTimer | undefined;
  for (const kind of SLA_KINDS) {
    const { state, at, remainingMinutes, dueAt } = sla.timers[kind];
    const runs = state === 'ok' || state === 'warning' || state === 'breached';
    if (!runs || at !== null || remainingMinutes === null) continue;
    if (!next || remainingMinutes < next.remaining)
      next = { kind, remaining: remainingMinutes, dueAt };
  }
  return next;
}

/**
 * The seconds left to show as a clock, or null to show minutes. Only in the last hour, and only while the clock and the
 * SLA run together: the time left counts the service's working hours, so a due time further off than the minutes left
 * means non-working time lies between, and counting down by the wall clock would be wrong.
 */
function useSecondsLeft({ remaining, dueAt }: NextTimer): number | null {
  const lastHour = remaining >= 0 && remaining < 60;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!lastHour) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [lastHour]);
  if (!lastHour || !dueAt) return null;
  const seconds = Math.ceil((Date.parse(dueAt) - now) / 1000);
  return Math.abs(seconds / 60 - remaining) <= 2 ? Math.max(0, seconds) : null;
}

/** `47:12`, as the last hour counts down. */
function clock(seconds: number): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}

function TimeLeftBadge({
  next,
  warning,
}: {
  readonly next: NextTimer;
  readonly warning: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const seconds = useSecondsLeft(next);
  const duration =
    seconds === null ? format.duration(next.remaining) : clock(seconds);
  return (
    <StatusBadge
      tone={warning ? 'warning' : 'success'}
      size='sm'
      className='tabular-nums'
      title={t(`services.kind.${next.kind}`)}
    >
      {t('tickets.sla.remaining', { duration })}
    </StatusBadge>
  );
}

/**
 * The SLA beside a ticket's title: how long the next timer has left, in few words (which timer it is on hover, and in
 * the side column), in the tone of how it stands. A breach already
 * settled (a late first response, say) keeps the whole ticket at "breached", so a later timer's time left does not read
 * as all being well; with no timer running the badge says where the SLA stands.
 */
export function TicketSlaBadge({ sla }: { readonly sla: Sla }): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const next = nextTimer(sla);
  if (next && next.remaining < 0)
    return (
      <StatusBadge
        tone='danger'
        size='sm'
        title={t(`services.kind.${next.kind}`)}
      >
        {t('tickets.sla.overdue', {
          duration: format.duration(next.remaining),
        })}
      </StatusBadge>
    );
  if (next && sla.status !== 'breached')
    return <TimeLeftBadge next={next} warning={sla.status === 'warning'} />;
  if (
    sla.status !== 'breached' &&
    SLA_KINDS.some((kind) => sla.timers[kind].state === 'paused')
  )
    return (
      <StatusBadge tone='neutral' size='sm'>
        {t('tickets.sla.headerPaused')}
      </StatusBadge>
    );
  return <SlaBadge status={sla.status} size='sm' withPrefix />;
}
