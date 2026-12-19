import { useTranslation } from '@nocobase/i18n/client';
import { format, type Locale } from 'date-fns';
import { CalendarIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';

import { Button } from '#components/ui/button';
import { PopoverCalendar } from '#components/popover-calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#components/ui/popover';
import { cn } from 'cn';

export interface DatePickerProps {
  /** The trigger's id, for a `FieldLabel htmlFor`. */
  readonly id?: string;
  /** The form field it fills, so `FeedbackForm` finds it, and the `FieldError` beside it, after a failed submission. */
  readonly name?: string;
  readonly value: Date | undefined;
  readonly onChange: (date: Date | undefined) => void;
  /** A `date-fns` locale for the trigger and the calendar; English without one. */
  readonly locale?: Locale;
  /** Shown while no date is picked; "Pick a date" by default. */
  readonly placeholder?: string;
  readonly disabled?: boolean;
  readonly className?: string;
  /** Called when the popup closes, so a form can mark the field touched. */
  readonly onBlur?: () => void;
  /** The `date-fns` format of the value; the long `PPP` ("December 9th, 2026") by default, `PP` where room is short. */
  readonly dateFormat?: string;
}

/**
 * A single date: shadcn's Date Picker composition, an outline `Button` showing the value in the current language's
 * format that opens a `Calendar` in a `Popover` (guideline I10). It accepts neither `ref` nor `aria-invalid`, so the
 * `FieldError` below it carries a validation error.
 */
export function DatePicker({
  id,
  name,
  value,
  onChange,
  locale,
  placeholder,
  disabled = false,
  className,
  onBlur,
  dateFormat = 'PPP',
}: DatePickerProps): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) onBlur?.();
      }}
    >
      <PopoverTrigger
        render={
          <Button
            id={id}
            data-field-path={name}
            type='button'
            variant='outline'
            disabled={disabled}
            data-empty={value === undefined}
            className={cn(
              'justify-start text-left font-normal data-[empty=true]:text-muted-foreground',
              className,
            )}
          />
        }
      >
        <CalendarIcon data-icon='inline-start' />
        {value ? (
          <span className='truncate'>
            {format(value, dateFormat, { locale })}
          </span>
        ) : (
          <span>{placeholder ?? t('datePicker.placeholder')}</span>
        )}
      </PopoverTrigger>
      <PopoverContent className='w-auto p-0' align='start'>
        <PopoverCalendar
          mode='single'
          locale={locale}
          selected={value}
          defaultMonth={value}
          onSelect={(date) => {
            onChange(date);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
