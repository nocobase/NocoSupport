import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, Ref } from 'react';

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '#components/ui/combobox';

interface RegionOption {
  readonly value: string;
  readonly label: string;
}

/**
 * A country, or a country's province, chosen from a list searched by typing its name; cleared with the clear button.
 * The lists are long (some 250 countries, a country's provinces), so they filter as the name is typed.
 */
export function RegionPicker({
  id,
  options,
  value,
  onChange,
  onBlur,
  inputRef,
  disabled,
  placeholder,
  invalid,
}: {
  readonly id: string;
  readonly options: readonly RegionOption[];
  /** A code, or null for none. */
  readonly value: string | null;
  readonly onChange: (value: string | null) => void;
  readonly onBlur?: () => void;
  readonly inputRef?: Ref<HTMLInputElement>;
  readonly disabled?: boolean;
  readonly placeholder?: string;
  readonly invalid?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  // A value the list does not have (yet) shows as its code.
  const chosen =
    value === null
      ? null
      : (options.find((option) => option.value === value) ?? {
          value,
          label: value,
        });
  return (
    <Combobox
      items={options}
      value={chosen}
      disabled={disabled}
      onValueChange={(item: RegionOption | null) =>
        onChange(item?.value ?? null)
      }
      itemToStringLabel={(item: RegionOption) => item.label}
      isItemEqualToValue={(item: RegionOption, current: RegionOption) =>
        item.value === current.value
      }
    >
      <ComboboxInput
        ref={inputRef}
        id={id}
        className='w-full'
        placeholder={placeholder ?? t('support.none')}
        aria-invalid={invalid || undefined}
        onBlur={onBlur}
        disabled={disabled}
        showClear={value !== null && !disabled}
      />
      <ComboboxContent>
        <ComboboxEmpty>{t('support.picker.empty')}</ComboboxEmpty>
        <ComboboxList>
          {(item: RegionOption) => (
            <ComboboxItem key={item.value} value={item}>
              {item.label}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
