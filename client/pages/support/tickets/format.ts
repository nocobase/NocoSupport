import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { useMemo } from 'react';

import type { SubstatusRef, TicketState } from './types.js';
import { clockHour } from '../../inbox/when.js';

export interface TicketFormat {
  /** A sub-status's own name, or the translated built-in label of its key. */
  readonly substatusName: (
    ref: Pick<SubstatusRef, 'key' | 'name'> | null | undefined,
  ) => string;
  /** The status people read; the lifecycle state only when there is none, as for an entry whose status is gone. */
  readonly statusLine: (
    status: TicketState,
    substatus: Pick<SubstatusRef, 'key' | 'name'> | null | undefined,
  ) => string;
  readonly number: (number: number) => string;
  /** A date and time, short, in the current language; without the year when it is this year. */
  readonly dateTime: (iso: string) => string;
  /** The full date and time, for a `title`. */
  readonly fullDateTime: (iso: string) => string;
  /** The full date of an instant without its time, for a `title`. */
  readonly fullDate: (iso: string) => string;
  /** A calendar date `YYYY-MM-DD` (or an instant), in the current language; without the year when it is this year. */
  readonly date: (value: string) => string;
  /** Business minutes as "2h 15m", "3d 4h" or "45m". */
  readonly duration: (minutes: number) => string;
  /** Business minutes in their largest unit, rounded down: "2h", "3d" or "45m", where a row has little room. */
  readonly roughDuration: (minutes: number) => string;
}

const BUILT_IN_KEYS = new Set([
  'open',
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
    // A date in the current year leaves its year out: the year says nothing there.
    const shortThisYear = new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      hour: clockHour(locale),
      minute: '2-digit',
    });
    const full = new Intl.DateTimeFormat(locale, {
      dateStyle: 'full',
      timeStyle: 'medium',
    });
    const fullDay = new Intl.DateTimeFormat(locale, { dateStyle: 'full' });
    const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
    const dayThisYear = new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
    });
    const thisYear = (date: Date): boolean =>
      date.getFullYear() === new Date().getFullYear();
    const dayOf = (date: Date): string =>
      (thisYear(date) ? dayThisYear : day).format(date);
    const substatusName: TicketFormat['substatusName'] = (ref) => {
      if (!ref) return '—';
      if (ref.name) return ref.name;
      return BUILT_IN_KEYS.has(ref.key)
        ? t(`tickets.substatus.${ref.key}`)
        : ref.key;
    };
    const duration = (input: number): string => {
      const minutes = Math.max(0, Math.round(Math.abs(input)));
      if (minutes < 60) return t('tickets.duration.m', { m: minutes });
      const hours = Math.floor(minutes / 60);
      if (hours < 24)
        return minutes % 60
          ? t('tickets.duration.hm', { h: hours, m: minutes % 60 })
          : t('tickets.duration.h', { h: hours });
      return hours % 24
        ? t('tickets.duration.dh', {
            d: Math.floor(hours / 24),
            h: hours % 24,
          })
        : t('tickets.duration.d', { d: hours / 24 });
    };

    const roughDuration = (input: number): string => {
      const minutes = Math.max(0, Math.round(Math.abs(input)));
      if (minutes < 60) return t('tickets.duration.m', { m: minutes });
      const hours = Math.floor(minutes / 60);
      return hours < 24
        ? t('tickets.duration.h', { h: hours })
        : t('tickets.duration.d', { d: Math.floor(hours / 24) });
    };

    return {
      substatusName,
      roughDuration,
      statusLine: (status, substatus) =>
        substatus ? substatusName(substatus) : t(`tickets.status.${status}`),
      number: (number) => t('tickets.number', { number }),
      dateTime: (iso) => {
        const date = new Date(iso);
        return (thisYear(date) ? shortThisYear : short).format(date);
      },
      fullDateTime: (iso) => full.format(new Date(iso)),
      fullDate: (iso) => fullDay.format(new Date(iso)),
      date: (value) => {
        // A calendar date is a local day; an instant is formatted where the viewer is.
        if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return dayOf(new Date(value));
        const [y = 0, m = 1, d = 1] = value.split('-').map(Number);
        return dayOf(new Date(y, m - 1, d));
      },
      duration,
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
