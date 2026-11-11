import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { format } from 'date-fns';
import { enUS, zhCN } from 'date-fns/locale';
import { CalendarIcon, XIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';

import { DatePicker } from '#components/date-picker';
import { Button } from '#components/ui/button';
import { Calendar } from '#components/ui/calendar';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '#components/ui/field';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '#components/ui/input-group';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#components/ui/popover';

import { type DueErrors, type DueValue, dueMoment } from './due.js';

/**
 * A due time's date and, optionally, its time, side by side from `sm` (design §3.11): a date without a time is due by
 * the end of that day, Clear empties both, and a moment in the past shows a muted warning that does not block saving.
 */
export function DueInput({
  idPrefix,
  value,
  onChange,
  errors,
  now,
  inlineCalendar = false,
  showClear = true,
  done = false,
}: {
  /** A task no longer to do: never overdue, so a past moment needs no warning. */
  readonly done?: boolean;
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
  const past = !done && moment !== null && moment.getTime() < now;
  const empty = !value.date && !value.time;
  const pickDate = (date: Date | undefined): void =>
    onChange({ date, time: value.time });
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
          {/* In the popover, under its own title, the calendar and the time need no headings of their own. */}
          <FieldLabel
            htmlFor={`${idPrefix}-date`}
            className={inlineCalendar ? 'sr-only' : undefined}
          >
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
          <FieldLabel
            htmlFor={`${idPrefix}-time`}
            className={inlineCalendar ? 'sr-only' : undefined}
          >
            {t('tasks.dueInput.time')}
          </FieldLabel>
          {/* Optional: its own clear button leaves the date alone, due by the end of that day, as a browser's time
              input has no way to empty itself but erasing each part. */}
          <InputGroup>
            <InputGroupInput
              id={`${idPrefix}-time`}
              type='time'
              value={value.time}
              aria-invalid={errors.time ? true : undefined}
              onChange={(event) =>
                onChange({ date: value.date, time: event.target.value })
              }
            />
            {value.time ? (
              <InputGroupAddon align='inline-end'>
                <InputGroupButton
                  size='icon-xs'
                  aria-label={t('tasks.dueInput.clearTime')}
                  title={t('tasks.dueInput.clearTime')}
                  onClick={() => onChange({ date: value.date, time: '' })}
                >
                  <XIcon />
                </InputGroupButton>
              </InputGroupAddon>
            ) : null}
          </InputGroup>
          {errors.time ? <FieldError>{errors.time}</FieldError> : null}
        </Field>
      </div>
      {/* Muted helper text on its own row, not an error: it neither marks the field invalid nor interrupts a screen
          reader. `w-0 min-w-full` wraps it to the width the fields set, so it never widens a popover. */}
      {past ? (
        <FieldDescription className='w-0 min-w-full text-xs'>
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

/**
 * A due time as one field of a form: a button as wide as the fields beside it, saying the date and time, that opens
 * both in a popover. What is wrong or past is said under it, once the popover is closed and no longer says so itself.
 */
export function DuePicker({
  id,
  value,
  onChange,
  errors,
  now,
}: {
  /** The trigger's id, for a `FieldLabel htmlFor`. */
  readonly id: string;
  readonly value: DueValue;
  readonly onChange: (value: DueValue) => void;
  readonly errors: DueErrors;
  readonly now: number;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const [open, setOpen] = useState(false);
  const dateLocale = locale.startsWith('zh') ? zhCN : enUS;
  const empty = !value.date && !value.time;
  const moment = dueMoment(value);
  const error = errors.date ?? errors.time;
  const text = [
    value.date ? format(value.date, 'PPP', { locale: dateLocale }) : '',
    value.time,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              id={id}
              type='button'
              variant='outline'
              data-empty={empty}
              aria-invalid={error ? true : undefined}
              className='w-full justify-start text-left font-normal data-[empty=true]:text-muted-foreground'
            />
          }
        >
          <CalendarIcon data-icon='inline-start' />
          <span className='truncate tabular-nums'>
            {empty ? t('tasks.dueInput.datePlaceholder') : text}
          </span>
        </PopoverTrigger>
        {/* A month and the time are taller than a phone's space beside the field: the popover scrolls within it. */}
        <PopoverContent
          align='start'
          className='max-h-(--available-height) w-auto max-w-[calc(100vw-2rem)] overflow-y-auto'
        >
          <div className='flex flex-col gap-3'>
            <DueInput
              idPrefix={`${id}-input`}
              value={value}
              errors={errors}
              now={now}
              inlineCalendar
              showClear={false}
              onChange={onChange}
            />
            <div className='flex justify-between gap-2'>
              <Button
                type='button'
                variant='ghost'
                size='sm'
                disabled={empty}
                onClick={() => onChange({ date: undefined, time: '' })}
              >
                {t('tasks.dueInput.clear')}
              </Button>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => setOpen(false)}
              >
                {t('tasks.dueInput.done')}
              </Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
      {!open && error ? <FieldError>{error}</FieldError> : null}
      {!open && !error && moment && moment.getTime() < now ? (
        <FieldDescription>{t('tasks.dueInput.past')}</FieldDescription>
      ) : null}
    </>
  );
}
