import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useState } from 'react';

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '#components/ui/combobox';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

import { isContainer } from './platform-copy.js';

/** Someone a new issue can be given to on its platform, as `taskExternalAssignees` lists them. */
export interface ExternalAssignee {
  readonly id: string;
  readonly name: string;
  readonly detail?: string | null;
}

// Typing a container asks only once it has paused, not for every letter of a name on its way.
const SETTLE_MS = 400;

/**
 * Who a new issue is given to on its platform, picked among the people the platform lists for the container: they
 * need not be anyone here, and the task's own owner stays who it is. Empty leaves it to the platform.
 */
export function AssigneeField({
  id,
  platform,
  container,
  value,
  onChange,
  disabled,
  placeholder,
  className,
}: {
  readonly id: string;
  readonly platform: string;
  /** Where the issue goes; nothing is listed until it reads as one. */
  readonly container: string;
  readonly value: ExternalAssignee | null;
  readonly onChange: (value: ExternalAssignee | null) => void;
  readonly disabled?: boolean;
  /** Where the field has no label of its own (the list's quick line), the label stands in for "none". */
  readonly placeholder?: string;
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  const [settled, setSettled] = useState(container.trim());
  useEffect(() => {
    const timer = setTimeout(() => setSettled(container.trim()), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [container]);
  const ready = isContainer(platform, settled);
  const list = useListData<{ data: readonly ExternalAssignee[] }>(
    `taskExternalAssignees?platform=${encodeURIComponent(platform)}&repo=${encodeURIComponent(settled)}`,
    { active: ready && !disabled },
  );
  const people = ready ? (list.data?.data ?? []) : [];
  const loading = ready && !list.data && !list.error;
  return (
    <Combobox
      items={people}
      value={value}
      disabled={disabled}
      onValueChange={(item: ExternalAssignee | null) => onChange(item)}
      itemToStringLabel={(item: ExternalAssignee) => item.name}
      isItemEqualToValue={(item: ExternalAssignee, current: ExternalAssignee) =>
        item.id === current.id
      }
    >
      <ComboboxInput
        id={id}
        className={cn('w-full', className)}
        placeholder={placeholder ?? t('tasks.form.assigneeNone')}
        disabled={disabled}
        showClear={value !== null && !disabled}
      />
      {/* As wide as the longest name and its email, within the screen. */}
      <ComboboxContent className='w-max max-w-(--available-width) min-w-(--anchor-width)'>
        {/* The list is as wide as its text, so the note keeps its own inset from the edges. */}
        <ComboboxEmpty className='px-3'>
          {loading
            ? t('status.loading')
            : ready
              ? t('support.picker.empty')
              : t('tasks.form.assigneeWaiting')}
        </ComboboxEmpty>
        <ComboboxList>
          {(item: ExternalAssignee) => (
            <ComboboxItem key={item.id} value={item}>
              {item.name}
              {item.detail && item.detail !== item.name ? (
                <span className='text-muted-foreground'>{item.detail}</span>
              ) : null}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
