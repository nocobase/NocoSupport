import { useTranslation } from '@nocobase/i18n/client';
import { useCallback } from 'react';

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Whether a moment falls on the viewer's today. */
export function isToday(iso: string): boolean {
  return sameDay(new Date(iso), new Date());
}

/** The time of day of a moment, in the viewer's language ("2:02 PM", "14:02"). */
export function useClock(): (iso: string) => string {
  const { i18n } = useTranslation();
  const language = i18n.language;
  return useCallback(
    (iso: string) =>
      new Intl.DateTimeFormat(language, {
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(iso)),
    [language],
  );
}

/**
 * An absolute moment in the viewer's language and time zone, as one phrase of a sentence: "今天 14:30" / "today at
 * 14:30", tomorrow, another day this year, or with the year (inbox design §6.1). A relative time would go stale while
 * an item waits in the inbox.
 */
export function useWhen(): (iso: string) => string {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  return useCallback(
    (iso: string) => {
      const at = new Date(iso);
      const now = new Date();
      const tomorrow = new Date(now);
      tomorrow.setDate(now.getDate() + 1);
      const time = new Intl.DateTimeFormat(language, {
        hour: 'numeric',
        minute: '2-digit',
      }).format(at);
      if (sameDay(at, now)) return t('supportInbox.when.today', { time });
      if (sameDay(at, tomorrow))
        return t('supportInbox.when.tomorrow', { time });
      const date = new Intl.DateTimeFormat(language, {
        month: 'short',
        day: 'numeric',
        ...(at.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
      }).format(at);
      return t('supportInbox.when.date', { date, time });
    },
    [language, t],
  );
}

/** A calendar date (`YYYY-MM-DD`) in the viewer's language, with the year. */
export function useCalendarDate(): (day: string) => string {
  const { i18n } = useTranslation();
  const language = i18n.language;
  return useCallback(
    (day: string) => {
      const [year, month, date] = day.slice(0, 10).split('-').map(Number);
      if (!year || !month || !date) return day;
      return new Intl.DateTimeFormat(language, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(new Date(year, month - 1, date));
    },
    [language],
  );
}
