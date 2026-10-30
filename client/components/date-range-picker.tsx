import {
  endOfMonth,
  format,
  startOfMonth,
  subDays,
  subMonths,
  type Locale,
} from 'date-fns';
import { CalendarIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';
import type { DateRange } from 'react-day-picker';

import { Button } from '#components/ui/button';
import { Calendar } from '#components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#components/ui/popover';
import { useIsMobile } from '#hooks/use-mobile';
import { cn } from 'cn';

export interface DateRangeValue {
  readonly from: Date;
  readonly to: Date;
}

export interface DateRangePickerLabels {
  /** Shown while no range is picked. */
  readonly placeholder: string;
  /** The trigger's accessible name. */
  readonly label: string;
  /** Joins the two ends, with `{{from}}` and `{{to}}`. */
  readonly range: (from: string, to: string) => string;
  readonly presets: {
    readonly last7: string;
    readonly last30: string;
    readonly thisMonth: string;
    readonly lastMonth: string;
    readonly last90: string;
  };
}

export interface DateRangePickerProps {
  readonly id?: string;
  readonly value: DateRangeValue | undefined;
  readonly onChange: (value: DateRangeValue | undefined) => void;
  readonly labels: DateRangePickerLabels;
  /** A `date-fns` locale for the trigger and the calendar. */
  readonly locale?: Locale;
  readonly className?: string;
}

/**
 * A range of days (guideline I10): an outline `Button` showing both ends that opens `Calendar mode='range'` in a
 * `Popover`, two months side by side from `md` up, with the quick presets beside it. Every word comes from `labels`,
 * so the caller translates them.
 */
export function DateRangePicker({
  id,
  value,
  onChange,
  labels,
  locale,
  className,
}: DateRangePickerProps): ReactElement {
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  // The first click of a new range picks only its start; it becomes the value once both ends are chosen.
  const [draft, setDraft] = useState<DateRange | undefined>();

  // The presets are worked out when one is picked, so the page never holds a stale "today".
  const presets: {
    readonly label: string;
    readonly range: (today: Date) => DateRangeValue;
  }[] = [
    {
      label: labels.presets.last7,
      range: (today) => ({ from: subDays(today, 6), to: today }),
    },
    {
      label: labels.presets.last30,
      range: (today) => ({ from: subDays(today, 29), to: today }),
    },
    {
      label: labels.presets.thisMonth,
      range: (today) => ({ from: startOfMonth(today), to: today }),
    },
    {
      label: labels.presets.lastMonth,
      range: (today) => ({
        from: startOfMonth(subMonths(today, 1)),
        to: endOfMonth(subMonths(today, 1)),
      }),
    },
    {
      label: labels.presets.last90,
      range: (today) => ({ from: subDays(today, 89), to: today }),
    },
  ];

  const shown = draft ?? value;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setDraft(undefined);
      }}
    >
      <PopoverTrigger
        render={
          <Button
            id={id}
            type='button'
            variant='outline'
            aria-label={labels.label}
            data-empty={value === undefined}
            className={cn(
              'justify-start text-left font-normal data-[empty=true]:text-muted-foreground',
              className,
            )}
          />
        }
      >
        <CalendarIcon data-icon='inline-start' />
        <span className='truncate'>
          {value
            ? labels.range(
                format(value.from, 'PP', { locale }),
                format(value.to, 'PP', { locale }),
              )
            : labels.placeholder}
        </span>
      </PopoverTrigger>
      <PopoverContent className='w-auto p-0' align='start'>
        <div className='flex flex-col md:flex-row'>
          <div className='flex flex-wrap gap-1 border-b p-2 md:flex-col md:border-r md:border-b-0'>
            {presets.map((preset) => (
              <Button
                key={preset.label}
                type='button'
                variant='ghost'
                size='sm'
                className='justify-start'
                onClick={() => {
                  onChange(preset.range(new Date()));
                  setOpen(false);
                }}
              >
                {preset.label}
              </Button>
            ))}
          </div>
          <Calendar
            mode='range'
            locale={locale}
            numberOfMonths={mobile ? 1 : 2}
            defaultMonth={shown?.from}
            selected={shown}
            onSelect={(range: DateRange | undefined) => {
              if (range?.from && range.to && draft?.from) {
                onChange({ from: range.from, to: range.to });
                setDraft(undefined);
                setOpen(false);
              } else {
                setDraft(
                  range?.from ? { from: range.from, to: undefined } : undefined,
                );
              }
            }}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
