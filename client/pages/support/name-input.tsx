import { useTranslation } from '@nocobase/i18n/client';
import type { ComponentProps, ReactElement } from 'react';

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '#components/ui/input-group';
import { cn } from 'cn';

import { nameLimit, nameMaxLength, nameWidth } from './name-width.js';

/**
 * How much of a name's limit is used, as "4/20": in the reader's own unit (`nameLimit`), red past the limit. `id`
 * lets the input point at it with `aria-describedby`.
 */
export function NameCounter({
  id,
  max,
  value,
  className,
}: {
  readonly id?: string;
  readonly max: number;
  readonly value: string;
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  const limit = nameLimit(max, value);
  return (
    <span
      id={id}
      aria-label={t('support.nameCount', limit)}
      className={cn(
        'text-xs text-muted-foreground tabular-nums',
        nameWidth(value) > max && 'text-destructive',
        className,
      )}
    >
      {t('support.nameCounter', limit)}
    </span>
  );
}

/**
 * A name's input with its counter at the end, for every name held to a width (`name-width.ts`). Takes an input's
 * props; `column` is the name's column length when it is not 64.
 */
export function NameInput({
  id,
  max,
  column,
  value,
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'value' | 'maxLength'> & {
  readonly id: string;
  readonly max: number;
  readonly column?: number;
  readonly value: string;
}): ReactElement {
  return (
    <InputGroup className={className}>
      <InputGroupInput
        {...props}
        id={id}
        value={value}
        maxLength={nameMaxLength(max, column)}
        aria-describedby={`${id}-count`}
      />
      <InputGroupAddon align='inline-end'>
        <InputGroupText>
          <NameCounter id={`${id}-count`} max={max} value={value} />
        </InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  );
}
