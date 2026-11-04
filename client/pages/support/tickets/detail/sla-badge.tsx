import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';

import { SlaDetails, TicketSlaTag } from '../sla-tag.js';
import {
  SLA_KINDS,
  type Sla,
  type SlaKind,
  type TimerState,
} from '../types.js';
import { type LiveSla, useLiveSla } from './live-sla.js';
import { useTimerLines } from './timer-lines.js';

interface NextTimer {
  readonly kind: SlaKind;
  readonly remaining: number;
  readonly secondsLeft: number | null;
}

/** The timer still running that comes due first, the most overdue when several have passed. */
function nextTimer(sla: LiveSla): NextTimer | undefined {
  let next: NextTimer | undefined;
  for (const kind of SLA_KINDS) {
    const { state, at, remainingMinutes, secondsLeft } = sla.timers[kind];
    const runs = state === 'ok' || state === 'warning' || state === 'breached';
    if (!runs || at !== null || remainingMinutes === null) continue;
    if (!next || remainingMinutes < next.remaining)
      next = { kind, remaining: remainingMinutes, secondsLeft };
  }
  return next;
}

/**
 * The timers the tag speaks for: every one overdue once any is, else the next due, else those paused; of a done ticket
 * that missed a target, those it missed.
 */
function timersOfTag(sla: LiveSla, next: NextTimer | undefined): SlaKind[] {
  const inState = (state: TimerState) =>
    SLA_KINDS.filter((kind) => sla.timers[kind].state === state);
  const breached = inState('breached');
  const overdue = breached.filter((kind) => sla.timers[kind].at === null);
  if (overdue.length > 0) return overdue;
  if (sla.status === 'breached' && breached.length > 0) return breached;
  if (next) return [next.kind];
  const paused = inState('paused');
  if (paused.length > 0) return paused;
  return SLA_KINDS.filter((kind) => sla.timers[kind].state !== 'none');
}

/**
 * The SLA tag of a ticket's page, by its title and on its SLA card: the same tag as in the lists, of the timer still
 * running that comes due first, on hover the details of the timers it speaks for. With none running but one paused, it
 * says so.
 */
export function TicketSlaBadge({
  sla: read,
}: {
  readonly sla: Sla;
}): ReactElement {
  const { t } = useTranslation();
  const timerLines = useTimerLines();
  const sla = useLiveSla(read);
  const next = nextTimer(sla);
  const details = timersOfTag(sla, next).map((kind) => ({
    label: t(`services.kind.${kind}`),
    lines: timerLines(kind, sla.timers[kind]),
  }));
  return (
    <SlaDetails details={details}>
      {!next &&
      sla.status !== 'breached' &&
      SLA_KINDS.some((kind) => sla.timers[kind].state === 'paused') ? (
        <StatusBadge tone='neutral' size='sm'>
          {t('tickets.sla.headerPaused')}
        </StatusBadge>
      ) : (
        <TicketSlaTag
          sla={{
            status: sla.status,
            secondsLeft: next?.secondsLeft ?? null,
            remainingMinutes: next?.remaining ?? null,
          }}
          size='sm'
        />
      )}
    </SlaDetails>
  );
}
