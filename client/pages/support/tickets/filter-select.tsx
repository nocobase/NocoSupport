import type { ReactElement } from 'react';

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { cn } from 'cn';

/** Every `SelectContent` grows with its options and wraps a long one (guideline I12). */
export const SELECT_CONTENT =
  'w-auto max-w-[min(var(--container-sm),var(--available-width))] min-w-(--anchor-width) [&_[data-slot=select-item]>:first-child]:whitespace-normal';

export interface FilterOption {
  readonly value: string;
  readonly label: string;
}

export interface FilterGroup {
  readonly label?: string;
  readonly options: readonly FilterOption[];
}

/**
 * A toolbar filter: a `Select` whose first option (`all`) means no filter. `'all'`, null and a value the options do
 * not list all clear it.
 */
export function FilterSelect({
  id,
  value,
  allLabel,
  groups,
  onChange,
  'aria-label': ariaLabel,
  className = 'w-full sm:w-40',
}: {
  readonly id?: string;
  readonly value: string | undefined;
  readonly allLabel: string;
  readonly groups: readonly FilterGroup[];
  readonly onChange: (value: string | null) => void;
  readonly 'aria-label': string;
  readonly className?: string;
}): ReactElement {
  const items = [
    { value: 'all', label: allLabel },
    ...groups.flatMap((group) => group.options),
  ];
  const current = items.some((item) => item.value === value)
    ? (value ?? 'all')
    : 'all';
  return (
    <Select
      items={items}
      value={current}
      onValueChange={(next: string | null) =>
        onChange(next && next !== 'all' ? next : null)
      }
    >
      <SelectTrigger id={id} className={cn(className)} aria-label={ariaLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className={SELECT_CONTENT}>
        <SelectGroup>
          <SelectItem value='all'>{allLabel}</SelectItem>
        </SelectGroup>
        {groups.map((group) => (
          <SelectGroup key={group.label ?? 'options'}>
            {group.label ? <SelectLabel>{group.label}</SelectLabel> : null}
            {group.options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
