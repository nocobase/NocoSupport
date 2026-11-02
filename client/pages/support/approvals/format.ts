import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { useMemo } from 'react';

import { useTicketFormat } from '../tickets/format.js';
import {
  type ApprovalItemRef,
  type ApprovalRuleRef,
  BUILT_IN_ITEMS,
} from './types.js';

export interface ApprovalFormat {
  /** `AP-12`. */
  readonly number: (number: number) => string;
  /** An item's own name, or the translated label of a built-in key. */
  readonly itemName: (item: ApprovalItemRef | null | undefined) => string;
  /** An amount as `1,000.00` in the current language, without a currency (phase one). */
  readonly amount: (amount: string | number) => string;
  /** "Refund, amount ≥ 1,000.00" / "Any item" — what a rule matches. */
  readonly ruleSummary: (rule: ApprovalRuleRef) => string;
  readonly dateTime: (iso: string) => string;
  readonly fullDateTime: (iso: string) => string;
  /** A ticket's `NS-1009`. */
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
      ruleSummary: (rule) => {
        const item = rule.item ? itemName(rule.item) : t('approvals.anyItem');
        return rule.minAmount === null
          ? item
          : t('approvals.ruleWithAmount', {
              item,
              amount: amount(rule.minAmount),
            });
      },
      dateTime: ticketFormat.dateTime,
      fullDateTime: ticketFormat.fullDateTime,
      ticketNumber: ticketFormat.number,
    };
  }, [locale, t, ticketFormat]);
}

/** Text a person typed as an amount (`1,000.5`, `１０００`): the API's decimal text, or undefined when it is not one. */
export function parseAmount(text: string): string | null | undefined {
  const value = text
    .trim()
    .replace(/[０-９]/gu, (digit) =>
      String.fromCharCode(digit.charCodeAt(0) - 0xfee0),
    )
    .replace(/[,，\s]/gu, '')
    .replace(/。/gu, '.');
  if (value === '') return null;
  if (!/^\d{1,12}(?:\.\d{1,2})?$/u.test(value)) return undefined;
  return value;
}

/** The API's amount text as the form edits it: `"1000.00"` → `1000`, `"1000.50"` → `1000.5`. */
export function amountInput(amount: string | null): string {
  if (amount === null) return '';
  const number = Number(amount);
  return Number.isFinite(number) ? String(number) : amount;
}
