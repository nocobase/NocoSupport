import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { useMemo } from 'react';

import type { Service } from '../types.js';

export type DurationUnit = 'minutes' | 'hours' | 'days';

const MINUTES: Record<DurationUnit, number> = {
  minutes: 1,
  hours: 60,
  days: 24 * 60,
};

/** A target in minutes as the largest unit that divides it exactly: 240 is 4 hours, 4320 is 3 days. */
export function splitMinutes(minutes: number): {
  readonly value: number;
  readonly unit: DurationUnit;
} {
  if (minutes % MINUTES.days === 0)
    return { value: minutes / MINUTES.days, unit: 'days' };
  if (minutes % MINUTES.hours === 0)
    return { value: minutes / MINUTES.hours, unit: 'hours' };
  return { value: minutes, unit: 'minutes' };
}

export function toMinutes(value: number, unit: DurationUnit): number {
  return value * MINUTES[unit];
}

/** ISO weekday 1 (Monday) to 7 (Sunday): 2024-01-01 was a Monday. */
function weekdayDate(day: number): Date {
  return new Date(2024, 0, day);
}

export interface ServiceFormat {
  /** "4 hours", "3 days", or "—" when the target is not tracked (design §3). */
  readonly duration: (minutes: number | null) => string;
  /** "24×7", or "Mon–Fri 09:00–18:00 Asia/Shanghai". */
  readonly hours: (
    service: Pick<
      Service,
      'hoursMode' | 'workDays' | 'dayStart' | 'dayEnd' | 'timezone'
    >,
  ) => string;
  /** A weekday's short name in the current language. */
  readonly weekday: (day: number) => string;
}

export function useServiceFormat(): ServiceFormat {
  const { t } = useTranslation();
  const { locale } = useLocale();
  return useMemo(() => {
    const weekdayFormat = new Intl.DateTimeFormat(locale, { weekday: 'short' });
    const weekday = (day: number): string =>
      weekdayFormat.format(weekdayDate(day));
    const duration = (minutes: number | null): string => {
      if (minutes === null) return '—';
      const { value, unit } = splitMinutes(minutes);
      return t(`services.duration.${unit}`, { count: value });
    };
    const hours: ServiceFormat['hours'] = (service) => {
      if (service.hoursMode === 'always') return t('services.hours.always');
      const days = [...(service.workDays ?? [])].sort((a, b) => a - b);
      // Consecutive days of three or more read as a range: Mon–Fri, Mon, Wed, Fri.
      const parts: string[] = [];
      for (let index = 0; index < days.length;) {
        let end = index;
        while (end + 1 < days.length && days[end + 1] === (days[end] ?? 0) + 1)
          end += 1;
        const from = days[index] ?? 1;
        const to = days[end] ?? from;
        if (end - index >= 2)
          parts.push(
            t('services.hours.range', {
              from: weekday(from),
              to: weekday(to),
            }),
          );
        else
          for (let day = index; day <= end; day += 1)
            parts.push(weekday(days[day] ?? from));
        index = end + 1;
      }
      return [
        parts.join(t('services.hours.separator')),
        service.dayStart && service.dayEnd
          ? `${service.dayStart}–${service.dayEnd}`
          : null,
        service.timezone,
      ]
        .filter(Boolean)
        .join(' ');
    };
    return { duration, hours, weekday };
  }, [locale, t]);
}
