import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useMemo, useRef, useState } from 'react';

import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#components/ui/popover';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';

import { RowError } from '../../inline-fields.js';
import type { Company } from '../../types.js';

/** The currencies the server accepts (`CURRENCIES` in server/routes/support/schemas.ts); a fixed list for now. */
const CURRENCIES = [
  'CNY',
  'USD',
  'EUR',
  'HKD',
  'JPY',
  'GBP',
  'SGD',
  'AUD',
  'CAD',
  'KRW',
] as const;

export interface RevenueValues {
  readonly annualRevenue: string | null;
  readonly currency: string | null;
}

/**
 * A company's annual revenue as one value in its currency ("CN¥35,000,000"), as NocoCRM shows an amount. A click
 * opens a pop-up with the currency and the number, saved together when it closes; Escape leaves them as they were,
 * Enter in the number saves.
 */
export function RevenueField({
  id,
  label,
  company,
  editable,
  error,
  onSave,
}: {
  readonly id: string;
  readonly label: string;
  readonly company: Pick<Company, 'annualRevenue' | 'currency'>;
  readonly editable: boolean;
  /** Why the last save was refused; the pop-up stays open meanwhile. */
  readonly error?: string;
  /** Saves the changed revenue; `false` keeps the pop-up open with what was typed. */
  readonly onSave: (values: RevenueValues) => Promise<boolean>;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ amount: '', currency: '' });
  const [saving, setSaving] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  const currencyNames = useMemo(() => {
    let names: Intl.DisplayNames | undefined;
    try {
      names = new Intl.DisplayNames([locale], { type: 'currency' });
    } catch {
      names = undefined;
    }
    return CURRENCIES.map((code) => ({
      value: code,
      label: `${names?.of(code) ?? code} (${code})`,
    }));
  }, [locale]);

  const amount = company.annualRevenue;
  const shown =
    amount === null ? (
      <span data-placeholder='' className='text-muted-foreground'>
        —
      </span>
    ) : (
      <span className='tabular-nums'>
        {company.currency
          ? new Intl.NumberFormat(locale, {
              style: 'currency',
              currency: company.currency,
              // A whole amount: revenue sizes a customer, it is not counted in cents.
              maximumFractionDigits: 0,
            }).format(Number(amount))
          : new Intl.NumberFormat(locale, {
              maximumFractionDigits: 0,
            }).format(Number(amount))}
      </span>
    );

  if (!editable)
    return (
      <div id={id} className='py-1'>
        {shown}
      </div>
    );

  const typed = draft.amount.trim().replace(/,/gu, '');
  async function finish(): Promise<void> {
    if (saving) return;
    const next: RevenueValues = {
      annualRevenue: typed === '' ? null : typed,
      currency: typed === '' ? null : draft.currency || null,
    };
    const unchanged =
      (next.annualRevenue === null
        ? amount === null
        : amount !== null && Number(next.annualRevenue) === Number(amount)) &&
      (next.annualRevenue === null || next.currency === company.currency);
    if (unchanged) {
      setOpen(false);
      return;
    }
    setSaving(true);
    const saved = await onSave(next);
    setSaving(false);
    if (saved) setOpen(false);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        if (next) {
          setDraft({
            amount: amount === null ? '' : String(Math.round(Number(amount))),
            // A new amount starts in the reader's own currency when it is one the list has.
            currency:
              company.currency ??
              (locale.startsWith('zh')
                ? 'CNY'
                : locale === 'en-US'
                  ? 'USD'
                  : ''),
          });
          setOpen(true);
          return;
        }
        // As an inline value: Escape leaves it as it was; any other way out saves, staying open until it can.
        if (details.reason === 'escape-key') {
          setOpen(false);
          return;
        }
        void finish();
      }}
    >
      <PopoverTrigger
        id={id}
        nativeButton={false}
        render={<div />}
        aria-label={label}
        className='-mx-2 block min-h-7 cursor-text rounded-md px-2 py-1 text-left transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring'
      >
        {shown}
      </PopoverTrigger>
      <PopoverContent
        // Beside the side column, toward the page's middle.
        side='left'
        align='start'
        sideOffset={8}
        className='w-80 gap-3 p-3'
        initialFocus={amountRef}
      >
        <div className='grid grid-cols-[minmax(0,1fr)_8rem] gap-2'>
          <div className='grid gap-1.5'>
            <Label htmlFor={`${id}-amount`}>
              {t('companies.fields.amount')}
            </Label>
            <Input
              ref={amountRef}
              id={`${id}-amount`}
              inputMode='numeric'
              value={draft.amount}
              onChange={(event) =>
                setDraft((before) => ({
                  ...before,
                  amount: event.target.value,
                }))
              }
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                void finish();
              }}
            />
          </div>
          <div className='grid gap-1.5'>
            <Label htmlFor={`${id}-currency`}>
              {t('companies.fields.currency')}
            </Label>
            <Select
              items={currencyNames}
              value={draft.currency || null}
              onValueChange={(value: string | null) =>
                setDraft((before) => ({ ...before, currency: value ?? '' }))
              }
            >
              <SelectTrigger id={`${id}-currency`} className='w-full'>
                <SelectValue>
                  {(value: string | null) => value ?? '—'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {currencyNames.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>
        <RowError message={error} />
      </PopoverContent>
    </Popover>
  );
}
