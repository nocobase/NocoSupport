import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { useMemo } from 'react';

import { useTicketFormat } from '../tickets/format.js';
import { APPROVAL_ITEMS } from './types.js';

export interface ApprovalFormat {
  /** `A-12`. */
  readonly number: (number: number) => string;
  /** An item's name, from its key. */
  readonly itemName: (item: string | null | undefined) => string;
  /** An amount as `1,000.00` in the current language, without a currency. */
  readonly amount: (amount: string | number) => string;
  /** Several people, any of whom may act: "A, B or C" in the current language. */
  readonly names: (names: readonly string[]) => string;
  readonly dateTime: (iso: string) => string;
  readonly fullDateTime: (iso: string) => string;
  /** A ticket's `#1009`. */
  readonly ticketNumber: (number: number) => string;
}

const ITEMS = new Set<string>(APPROVAL_ITEMS);

export function useApprovalFormat(): ApprovalFormat {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const ticketFormat = useTicketFormat();
  return useMemo(() => {
    const money = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const anyOf = new Intl.ListFormat(locale, { type: 'disjunction' });
    const itemName = (item: string | null | undefined): string => {
      if (!item) return '—';
      return ITEMS.has(item) ? t(`approvals.items.${item}`) : item;
    };
    const amount = (value: string | number): string => {
      const number = typeof value === 'number' ? value : Number(value);
      return Number.isFinite(number) ? money.format(number) : String(value);
    };
    return {
      number: (number) => t('approvals.numberLabel', { number }),
      itemName,
      amount,
      names: (names) => anyOf.format(names),
      dateTime: ticketFormat.dateTime,
      fullDateTime: ticketFormat.fullDateTime,
      ticketNumber: ticketFormat.number,
    };
  }, [locale, t, ticketFormat]);
}
