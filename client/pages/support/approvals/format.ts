import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { useMemo } from 'react';

import { useTicketFormat } from '../tickets/format.js';
import { type ApprovalItemRef, BUILT_IN_ITEMS } from './types.js';

export interface ApprovalFormat {
  /** `A-12`. */
  readonly number: (number: number) => string;
  /** An item's own name, or the translated label of a built-in key. */
  readonly itemName: (item: ApprovalItemRef | null | undefined) => string;
  /** An amount as `1,000.00` in the current language, without a currency (phase one). */
  readonly amount: (amount: string | number) => string;
  readonly dateTime: (iso: string) => string;
  readonly fullDateTime: (iso: string) => string;
  /** A ticket's `#1009`. */
  readonly ticketNumber: (number: number) => string;
}

const BUILT_IN = new Set<string>(BUILT_IN_ITEMS);

export function useApprovalFormat(): ApprovalFormat {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const ticketFormat = useTicketFormat();
  return useMemo(() => {
    const money = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const itemName = (item: ApprovalItemRef | null | undefined): string => {
      if (!item) return '—';
      if (item.name) return item.name;
      return BUILT_IN.has(item.key)
        ? t(`approvals.items.${item.key}`)
        : item.key;
    };
    const amount = (value: string | number): string => {
      const number = typeof value === 'number' ? value : Number(value);
      return Number.isFinite(number) ? money.format(number) : String(value);
    };
    return {
      number: (number) => t('approvals.numberLabel', { number }),
      itemName,
      amount,
      dateTime: ticketFormat.dateTime,
      fullDateTime: ticketFormat.fullDateTime,
      ticketNumber: ticketFormat.number,
    };
  }, [locale, t, ticketFormat]);
}
