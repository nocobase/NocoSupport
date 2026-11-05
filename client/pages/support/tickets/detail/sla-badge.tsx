import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';

import {
  type SlaDetail,
  SlaDetails,
  SlaResultTag,
  TicketSlaTag,
} from '../sla-tag.js';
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
 * A tag's details on hover. Beside the timer's name, and on a tag that gives the result, one that ended late needs only
 * the word: the card's row says more, as nothing around it says the timer is over.
 */
function useTagDetails(): (
  sla: LiveSla,
  kinds: readonly SlaKind[],
) => SlaDetail[] {
  const { t } = useTranslation();
  const timerLines = useTimerLines();
  return (sla, kinds) =>
    kinds.map((kind) => {
      const timer = sla.timers[kind];
      return {
        label: t(`services.kind.${kind}`),
        lines:
          timer.state === 'breached' && timer.at !== null && !timer.rounds
            ? [t('tickets.sla.status.breached')]
            : timerLines(kind, timer),
      };
    });
}

/**
 * The SLA tag beside a ticket's title, where no heading says what it is about: the same tag as in the lists, of the
 * timer still running that comes due first, on hover the details of the timers it speaks for. With none running it
 * names the SLA: paused, on track, or a done ticket's result; on hover, what went wrong if anything did.
 */
export function TicketSlaBadge({
  sla: read,
  done,
}: {
  readonly sla: Sla;
  readonly done: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const tagDetails = useTagDetails();
  const sla = useLiveSla(read);
  const next = nextTimer(sla);
  const paused =
    !next &&
    sla.status !== 'breached' &&
    SLA_KINDS.some((kind) => sla.timers[kind].state === 'paused');
  const fine = !next && !paused && sla.status === 'ok';
  const details = fine ? [] : tagDetails(sla, timersOfTag(sla, next));
  return (
    <SlaDetails details={details}>
      {paused ? (
        <StatusBadge tone='neutral' size='sm'>
          {t('tickets.sla.headerPaused')}
        </StatusBadge>
      ) : done ? (
        <SlaResultTag status={sla.status} named size='sm' />
      ) : fine ? (
        <StatusBadge tone='success' size='sm'>
          {t('tickets.sla.headerOk')}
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

/**
 * A done ticket's SLA result, by the SLA card's heading. Only then is there one: while a ticket is open, the rows below
 * say how each timer stands. On hover, the timers it missed.
 */
export function TicketSlaResult({
  sla: read,
}: {
  readonly sla: Sla;
}): ReactElement {
  const tagDetails = useTagDetails();
  const sla = useLiveSla(read);
  if (sla.status !== 'breached')
    return <SlaResultTag status={sla.status} size='sm' />;
  return (
    <SlaDetails details={tagDetails(sla, timersOfTag(sla, undefined))}>
      <SlaResultTag status={sla.status} size='sm' />
    </SlaDetails>
  );
}
