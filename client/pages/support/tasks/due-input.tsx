import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { enUS, zhCN } from 'date-fns/locale';
import { XIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { DatePicker } from '#components/date-picker';
import { Button } from '#components/ui/button';
import { Calendar } from '#components/ui/calendar';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';

import {
  DEFAULT_DUE_TIME,
  type DueErrors,
  type DueValue,
  dueMoment,
} from './due.js';

/**
 * A due time's date and time, side by side from `sm` (design §3.11): a date picked with the time empty takes 18:00,
 * Clear empties both, and a complete moment in the past shows a muted warning that does not block saving.
 */
export function DueInput({
  idPrefix,
  value,
  onChange,
  errors,
  now,
  inlineCalendar = false,
  showClear = true,
}: {
  /** Off in the popover, whose footer carries Clear (design §3.11). */
  readonly showClear?: boolean;
  /** In a popover the calendar shows in place, one month, instead of opening a popover of its own. */
  readonly inlineCalendar?: boolean;
  readonly idPrefix: string;
  readonly value: DueValue;
  readonly onChange: (value: DueValue) => void;
  readonly errors: DueErrors;
  readonly now: number;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const dateLocale = locale.startsWith('zh') ? zhCN : enUS;
  const moment = dueMoment(value);
  const past = moment !== null && moment.getTime() < now;
  const empty = !value.date && !value.time;
  const pickDate = (date: Date | undefined): void =>
    onChange({
      date,
      time: date && !value.time ? DEFAULT_DUE_TIME : value.time,
    });
  return (
    <div className='flex flex-col gap-2'>
      {/* F7: a time input needs 8rem beside a flexible date (design §12). */}
      <div
        className={
          inlineCalendar
            ? 'flex flex-col gap-3'
            : 'grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]'
        }
      >
        <Field data-invalid={errors.date ? true : undefined}>
          <FieldLabel htmlFor={`${idPrefix}-date`}>
            {t('tasks.dueInput.date')}
          </FieldLabel>
          {inlineCalendar ? (
            <Calendar
              id={`${idPrefix}-date`}
              mode='single'
              locale={dateLocale}
              selected={value.date}
              defaultMonth={value.date}
              onSelect={pickDate}
              className='rounded-md border p-2'
            />
          ) : (
            <DatePicker
              id={`${idPrefix}-date`}
              name={`${idPrefix}-date`}
              value={value.date}
              locale={dateLocale}
              placeholder={t('tasks.dueInput.datePlaceholder')}
              className='w-full'
              onChange={pickDate}
            />
          )}
          {errors.date ? <FieldError>{errors.date}</FieldError> : null}
        </Field>
        <Field data-invalid={errors.time ? true : undefined}>
          <FieldLabel htmlFor={`${idPrefix}-time`}>
            {t('tasks.dueInput.time')}
          </FieldLabel>
          <Input
            id={`${idPrefix}-time`}
            type='time'
            value={value.time}
            aria-invalid={errors.time ? true : undefined}
            onChange={(event) =>
              onChange({ date: value.date, time: event.target.value })
            }
          />
          {errors.time ? <FieldError>{errors.time}</FieldError> : null}
        </Field>
      </div>
      {/* Muted helper text on its own row, not an error: it neither marks the field invalid nor interrupts a screen
          reader. `w-0 min-w-full` wraps it to the width the fields set, so it never widens a popover. */}
      {past ? (
        <FieldDescription className='w-0 min-w-full'>
          {t('tasks.dueInput.past')}
        </FieldDescription>
      ) : null}
      {showClear && !empty ? (
        <Button
          type='button'
          variant='ghost'
          size='sm'
          className='self-end'
          onClick={() => onChange({ date: undefined, time: '' })}
        >
          <XIcon data-icon='inline-start' />
          {t('tasks.dueInput.clear')}
        </Button>
      ) : null}
    </div>
  );
}
