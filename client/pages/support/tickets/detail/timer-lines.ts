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
        // The outcome is all it says: when it happened is on the timeline.
        lines.push(
          timer.rounds
            ? t('tickets.sla.metRounds', { count: timer.rounds.total })
            : t('tickets.sla.met'),
        );
        break;
      case 'breached':
        // How far overdue says it is breached and still owed; one already settled says what came late, or a bare word
        // would read as not done yet.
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
        lines.push(
          timer.rounds
            ? t('tickets.sla.lateRounds', {
                late: timer.rounds.late,
                total: timer.rounds.total,
              })
            : kind === 'resolution'
              ? t('tickets.sla.completedLate')
              : t('tickets.sla.respondedLate'),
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
    // A round running now, after others that have ended.
    if (!timer.at && timer.rounds)
      lines.push(
        timer.rounds.late > 0
          ? t('tickets.sla.earlierRounds', {
              late: timer.rounds.late,
              total: timer.rounds.total,
            })
          : t('tickets.sla.earlierRoundsMet', { total: timer.rounds.total }),
      );
    return lines;
  };
}
