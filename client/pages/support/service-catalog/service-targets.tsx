import { useTranslation } from '@nocobase/i18n/client';
import { Fragment, type ReactElement } from 'react';
import { type Control, Controller } from 'react-hook-form';

import { cn } from 'cn';

import { Field, FieldError } from '#components/ui/field';
import { Input } from '#components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';

import {
  PRIORITIES,
  type Priority,
  TARGET_KINDS,
  type TargetKind,
} from '../values.js';
import { DURATION_UNITS, type ServiceFormValues } from './form-model.js';

/** As long as the popup's longest name, however the table narrows the select. */
const SELECT_CONTENT =
  'w-auto max-w-[min(var(--container-sm),var(--available-width))] min-w-(--anchor-width) [&_[data-slot=select-item]>:first-child]:whitespace-normal';
/** A line between one kind of target and the next, the only one the table needs. */
const KIND_START = 'border-l';

/**
 * Each priority on one line: every time limit beside its warning, under a heading saying which is which, instead of the
 * words repeated in all twelve. A duration is a few digits and a short unit, so its inputs take no more than that.
 */
export function ServiceTargets({
  control,
  disabled,
}: {
  readonly control: Control<ServiceFormValues>;
  readonly disabled: boolean;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div className='overflow-hidden rounded-lg border'>
      <Table className='min-w-max'>
        <TableHeader>
          <TableRow>
            <TableHead rowSpan={2}>{t('services.fields.priority')}</TableHead>
            {TARGET_KINDS.map((kind) => (
              <TableHead key={kind} colSpan={2} className={KIND_START}>
                {t(`services.kind.${kind}`)}
              </TableHead>
            ))}
          </TableRow>
          <TableRow>
            {TARGET_KINDS.map((kind) => (
              <Fragment key={kind}>
                <TableHead
                  className={cn(KIND_START, 'h-auto pb-2 text-xs font-normal')}
                >
                  {t('services.fields.targetLimit')}
                </TableHead>
                <TableHead className='h-auto pb-2 text-xs font-normal'>
                  {t('services.fields.warnBefore')}
                </TableHead>
              </Fragment>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {PRIORITIES.map((priority) => (
            <TableRow key={priority}>
              <TableCell className='align-top font-medium'>
                {t(`services.priority.${priority}`)}
              </TableCell>
              {TARGET_KINDS.map((kind) => {
                const names = {
                  priority: t(`services.priority.${priority}`),
                  kind: t(`services.kind.${kind}`),
                };
                return (
                  <Fragment key={kind}>
                    <TableCell className={cn(KIND_START, 'align-top')}>
                      <DurationInputs
                        control={control}
                        name={`targets.${priority}.${kind}`}
                        disabled={disabled}
                        valueLabel={t('services.fields.targetValue', names)}
                        unitLabel={t('services.fields.targetUnit', names)}
                      />
                    </TableCell>
                    <TableCell className='align-top'>
                      <DurationInputs
                        control={control}
                        name={`warnBefore.${priority}.${kind}`}
                        disabled={disabled}
                        valueLabel={t('services.fields.warnValue', names)}
                        unitLabel={t('services.fields.warnUnit', names)}
                      />
                    </TableCell>
                  </Fragment>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** A length of time: its number and its unit. */
function DurationInputs({
  control,
  name,
  disabled,
  valueLabel,
  unitLabel,
}: {
  readonly control: Control<ServiceFormValues>;
  readonly name:
    | `targets.${Priority}.${TargetKind}`
    | `warnBefore.${Priority}.${TargetKind}`;
  readonly disabled: boolean;
  readonly valueLabel: string;
  readonly unitLabel: string;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div className='flex items-start gap-1'>
      <Controller
        control={control}
        name={`${name}.value`}
        render={({ field, fieldState }) => (
          // A Field of its own, so the form finds this error rather than adding another.
          <Field data-invalid={fieldState.invalid} className='w-14 gap-1'>
            <Input
              {...field}
              type='number'
              inputMode='numeric'
              min={1}
              step={1}
              disabled={disabled}
              aria-label={valueLabel}
              aria-invalid={fieldState.invalid}
              // No spinner: it takes the room of the digits, and a time limit is typed.
              className='[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'
            />
            <FieldError
              className='text-xs whitespace-normal'
              errors={[fieldState.error]}
            />
          </Field>
        )}
      />
      <Controller
        control={control}
        name={`${name}.unit`}
        render={({ field }) => (
          <Select
            items={DURATION_UNITS.map((unit) => ({
              value: unit,
              label: t(`services.unit.${unit}`),
            }))}
            value={field.value}
            disabled={disabled}
            onValueChange={(value: string | null) => {
              if (value) field.onChange(value);
            }}
          >
            <SelectTrigger
              ref={field.ref}
              className='w-fit min-w-19 shrink-0'
              aria-label={unitLabel}
              onBlur={field.onBlur}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className={SELECT_CONTENT}>
              <SelectGroup>
                {DURATION_UNITS.map((unit) => (
                  <SelectItem key={unit} value={unit}>
                    {t(`services.unit.${unit}`)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        )}
      />
    </div>
  );
}
