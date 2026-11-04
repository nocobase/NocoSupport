import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { useMemo } from 'react';

import type { SubstatusRef, TicketState } from './types.js';

export interface TicketFormat {
  /** A sub-status's own name, or the translated built-in label of its key. */
  readonly substatusName: (
    ref: Pick<SubstatusRef, 'key' | 'name'> | null | undefined,
  ) => string;
  /** "Open · New". */
  readonly statusLine: (
    status: TicketState,
    substatus: Pick<SubstatusRef, 'key' | 'name'> | null | undefined,
  ) => string;
  readonly number: (number: number) => string;
  /** A date and time, short, in the current language. */
  readonly dateTime: (iso: string) => string;
  /** The full date and time, for a `title`. */
  readonly fullDateTime: (iso: string) => string;
  /** A calendar date `YYYY-MM-DD` (or an instant), in the current language. */
  readonly date: (value: string) => string;
  /** Business minutes as "2 h 15 min", "3 d 4 h" or "45 min". */
  readonly duration: (minutes: number) => string;
  /** The same to the minute, however long: `duration` leaves the minutes out past a day. */
  readonly exactDuration: (minutes: number) => string;
}

const BUILT_IN_KEYS = new Set([
  'new',
  'inProgress',
  'waitingInternal',
  'waitingCustomer',
  'scheduled',
  'resolved',
  'closed',
]);

export function useTicketFormat(): TicketFormat {
  const { t } = useTranslation();
  const { locale } = useLocale();
  return useMemo(() => {
    const short = new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    const full = new Intl.DateTimeFormat(locale, {
      dateStyle: 'full',
      timeStyle: 'medium',
    });
    const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
    const substatusName: TicketFormat['substatusName'] = (ref) => {
      if (!ref) return '—';
      if (ref.name) return ref.name;
      return BUILT_IN_KEYS.has(ref.key)
        ? t(`tickets.substatus.${ref.key}`)
        : ref.key;
    };
    const duration = (input: number): string => {
      const minutes = Math.max(0, Math.round(Math.abs(input)));
      if (minutes < 60)
        return t('services.duration.minutes', { count: minutes });
      const hours = Math.floor(minutes / 60);
      if (hours < 24)
        return minutes % 60
          ? t('tickets.duration.hm', { h: hours, m: minutes % 60 })
          : t('services.duration.hours', { count: hours });
      return hours % 24
        ? t('tickets.duration.dh', {
            d: Math.floor(hours / 24),
            h: hours % 24,
          })
        : t('services.duration.days', { count: hours / 24 });
    };

    return {
      substatusName,
      statusLine: (status, substatus) =>
        substatus
          ? t('tickets.statusLine', {
              status: t(`tickets.status.${status}`),
              substatus: substatusName(substatus),
            })
          : t(`tickets.status.${status}`),
      number: (number) => t('tickets.number', { number }),
      dateTime: (iso) => short.format(new Date(iso)),
      fullDateTime: (iso) => full.format(new Date(iso)),
      date: (value) => {
        // A calendar date is a local day; an instant is formatted where the viewer is.
        if (!/^\d{4}-\d{2}-\d{2}$/u.test(value))
          return day.format(new Date(value));
        const [y = 0, m = 1, d = 1] = value.split('-').map(Number);
        return day.format(new Date(y, m - 1, d));
      },
      duration,
      exactDuration: (input) => {
        const minutes = Math.max(0, Math.round(Math.abs(input)));
        const days = Math.floor(minutes / 1440);
        const hours = Math.floor((minutes % 1440) / 60);
        const rest = minutes % 60;
        if (days === 0 || rest === 0) return duration(minutes);
        return hours === 0
          ? t('tickets.duration.dm', { d: days, m: rest })
          : t('tickets.duration.dhm', { d: days, h: hours, m: rest });
      },
    };
  }, [locale, t]);
}

/** ⌘ on Apple platforms, Ctrl elsewhere: the modifier of the composer's send shortcut. */
export function sendModifierKey(): string {
  const platform =
    typeof navigator === 'undefined'
      ? ''
      : ((navigator as { userAgentData?: { platform?: string } }).userAgentData
          ?.platform ?? navigator.platform);
  return /mac|iphone|ipad|ipod/iu.test(platform) ? '⌘' : 'Ctrl';
}
