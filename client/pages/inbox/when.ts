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

/**
 * Hours as the locale's own short time writes them: two digits on a 24-hour clock (00:12, as "today at 00:12" and the
 * long form write it, not 0:12), the plain number on a 12-hour one (2:02 PM).
 */
export function clockHour(locale: string): '2-digit' | 'numeric' {
  const cycle = new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
  }).resolvedOptions().hourCycle;
  return cycle === 'h23' || cycle === 'h24' ? '2-digit' : 'numeric';
}

/** The time of day of a moment, in the viewer's language ("2:02 PM", "14:02"). */
export function useClock(): (iso: string) => string {
  const { i18n } = useTranslation();
  const language = i18n.language;
  return useCallback(
    (iso: string) =>
      new Intl.DateTimeFormat(language, {
        hour: clockHour(language),
        minute: '2-digit',
      }).format(new Date(iso)),
    [language],
  );
}

/**
 * An absolute moment in the viewer's language and time zone, as one phrase of a sentence: "today at
 * 14:30", tomorrow, another day this year, or with the year (inbox design §6.1). A relative time would go stale while
 * an item waits in the inbox.
 */
export function useWhen(): (
  iso: string,
  options?: { readonly dateOnly?: boolean },
) => string {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  return useCallback(
    (iso: string, options?: { readonly dateOnly?: boolean }) => {
      const at = new Date(iso);
      const now = new Date();
      const dateOnly = options?.dateOnly === true;
      const tomorrow = new Date(now);
      tomorrow.setDate(now.getDate() + 1);
      const time = new Intl.DateTimeFormat(language, {
        hour: clockHour(language),
        minute: '2-digit',
      }).format(at);
      if (sameDay(at, now))
        return dateOnly
          ? t('supportInbox.when.todayDate')
          : t('supportInbox.when.today', { time });
      if (sameDay(at, tomorrow))
        return dateOnly
          ? t('supportInbox.when.tomorrowDate')
          : t('supportInbox.when.tomorrow', { time });
      const date = new Intl.DateTimeFormat(language, {
        month: 'short',
        day: 'numeric',
        ...(at.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
      }).format(at);
      return dateOnly
        ? t('supportInbox.when.day', { date })
        : t('supportInbox.when.date', { date, time });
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
