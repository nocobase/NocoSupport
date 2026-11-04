import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { StatusBadge } from '#components/status-badge';

import { TicketSlaTag } from '../sla-tag.js';
import { SLA_KINDS, type Sla, type SlaKind } from '../types.js';
import { type LiveSla, useLiveSla } from './live-sla.js';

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
 * The SLA tag of a ticket's page, by its title and on its SLA card: the same tag as in the lists, of the timer still
 * running that comes due first (which one on hover, and in the SLA card). With none running but one paused, it says so.
 */
export function TicketSlaBadge({
  sla: read,
}: {
  readonly sla: Sla;
}): ReactElement {
  const { t } = useTranslation();
  const sla = useLiveSla(read);
  const next = nextTimer(sla);
  if (
    !next &&
    sla.status !== 'breached' &&
    SLA_KINDS.some((kind) => sla.timers[kind].state === 'paused')
  )
    return (
      <StatusBadge tone='neutral' size='sm'>
        {t('tickets.sla.headerPaused')}
      </StatusBadge>
    );
  return (
    <TicketSlaTag
      sla={{
        status: sla.status,
        secondsLeft: next?.secondsLeft ?? null,
        remainingMinutes: next?.remaining ?? null,
      }}
      size='sm'
      title={next ? t(`services.kind.${next.kind}`) : undefined}
    />
  );
}
