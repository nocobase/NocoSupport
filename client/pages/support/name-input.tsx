import { useTranslation } from '@nocobase/i18n/client';
import type { ComponentProps, ReactElement, ReactNode } from 'react';

import { FieldLabel } from '#components/ui/field';
import { Input } from '#components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '#components/ui/input-group';
import { cn } from 'cn';

import { nameLimit, nameMaxLength, nameWidth } from './name-width.js';

/**
 * How much of a name's limit is used, as "24 / 20", shown only once past the limit, in red: within it there is nothing
 * to say. Counted in characters, the same in every language (`nameLimit`). `id` lets the input point at it with
 * `aria-describedby`.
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
}): ReactElement | null {
  const { t } = useTranslation();
  const limit = nameLimit(max, value);
  if (nameWidth(value) <= max) return null;
  return (
    <span
      id={id}
      aria-label={t('support.nameCount', limit)}
      className={cn('text-xs text-destructive tabular-nums', className)}
    >
      {t('support.nameCounter', limit)}
    </span>
  );
}

/**
 * A name's label with its counter at the end of the label's line, as a new ticket's subject shows it: for a
 * `NameInput` under it, which the counter describes.
 */
export function NameLabel({
  htmlFor,
  max,
  value,
  children,
}: {
  readonly htmlFor: string;
  readonly max: number;
  readonly value: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <div className='flex items-center justify-between gap-3'>
      <FieldLabel htmlFor={htmlFor}>{children}</FieldLabel>
      <NameCounter id={`${htmlFor}-count`} max={max} value={value} />
    </div>
  );
}

/**
 * A name's input, for every name held to a count (`name-width.ts`), its counter on its label's line (`NameLabel`).
 * Takes an input's props; `column` is the name's column length when it is not 64. One with no label to hold the
 * counter (`counterInside`) shows it at its end.
 */
export function NameInput({
  id,
  max,
  column,
  value,
  className,
  counterInside = false,
  ...props
}: Omit<ComponentProps<'input'>, 'value' | 'maxLength'> & {
  readonly id: string;
  readonly max: number;
  readonly column?: number;
  readonly value: string;
  readonly counterInside?: boolean;
}): ReactElement {
  if (!counterInside)
    return (
      <Input
        {...props}
        id={id}
        value={value}
        className={className}
        maxLength={nameMaxLength(max, column)}
        aria-describedby={`${id}-count`}
      />
    );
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
