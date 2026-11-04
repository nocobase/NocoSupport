import { useTranslation } from '@nocobase/i18n/client';

import { useTicketFormat } from '../format.js';
import type { SlaKind } from '../types.js';
import { type LiveTimer, lastHourClock } from './live-sla.js';

/** How one SLA timer stands, in words, its main line first: the SLA card's row and the SLA tag's details say the same. */
export function useTimerLines(): (
  kind: SlaKind,
  timer: LiveTimer,
) => readonly string[] {
  const { t } = useTranslation();
  const format = useTicketFormat();
  return (kind, timer) => {
    const lines: string[] = [];
    switch (timer.state) {
      case 'none':
        lines.push(
          // A target that has not started: one waiting for the customer's next message.
          timer.target === null
            ? t('tickets.sla.none')
            : t('tickets.sla.startsOnCustomerReply'),
        );
        break;
      case 'paused':
        lines.push(t('tickets.sla.paused'));
        break;
      case 'met':
        // As the rows around it: where it stands, then the time in the smaller line.
        lines.push(t('tickets.sla.met'));
        if (timer.at) lines.push(format.dateTime(timer.at));
        break;
      case 'breached':
        // How far overdue says it is breached; only one already settled needs the word.
        if (!timer.at && timer.remainingMinutes !== null) {
          lines.push(
            t('tickets.sla.overdue', {
              duration: format.exactDuration(-timer.remainingMinutes),
            }),
          );
          if (timer.dueAt)
            lines.push(
              t('tickets.sla.dueAt', { time: format.dateTime(timer.dueAt) }),
            );
          break;
        }
        lines.push(t('tickets.sla.status.breached'));
        if (timer.at)
          lines.push(
            kind === 'resolution'
              ? t('tickets.sla.completedLate', {
                  time: format.dateTime(timer.at),
                })
              : t('tickets.sla.respondedLate', {
                  time: format.dateTime(timer.at),
                }),
          );
        break;
      default:
        if (timer.remainingMinutes !== null)
          lines.push(
            timer.remainingMinutes >= 0
              ? t('tickets.sla.remaining', {
                  // By the second in its last hour at risk, as the tag says it.
                  duration:
                    (timer.state === 'warning'
                      ? lastHourClock(timer.secondsLeft)
                      : null) ?? format.duration(timer.remainingMinutes),
                })
              : t('tickets.sla.overdue', {
                  duration: format.duration(-timer.remainingMinutes),
                }),
          );
        if (timer.dueAt)
          lines.push(
            t('tickets.sla.dueAt', { time: format.dateTime(timer.dueAt) }),
          );
    }
    return lines;
  };
}
