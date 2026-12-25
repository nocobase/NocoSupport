import { type ReactElement, type ReactNode, useState } from 'react';

import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from '#components/ui/combobox';
import { cn } from 'cn';

import type { PropertyFieldLabels, PropertyOption } from './property-fields.js';

const CREATE = '\u0000create:';

export interface PropertyMultiSelectFieldProps {
  readonly id: string;
  readonly options: readonly (PropertyOption & {
    readonly render?: ReactNode;
  })[];
  readonly value: readonly string[];
  readonly disabled?: boolean;
  readonly placeholder?: string;
  readonly onCreate?: (name: string) => Promise<string | undefined>;
  readonly onChange: (value: string[]) => void;
  readonly action?: ReactNode;
  readonly labels: PropertyFieldLabels;
  /** Edits an inline card's value: the options open with it, and closing them calls this. */
  readonly onDone?: () => void;
  readonly 'aria-label'?: string;
}

/**
 * The control of `PropertyMultiSelect`: chips over options, as tall as the other fields while they fit one line; with
 * `onCreate`, typing a new name offers to create it and selects the id it answers. `action` sits inside the field at
 * its end, such as a button that recolours the chosen items.
 *
 * In a file of its own because it brings the combobox with it. A form that shows it at once imports it from here;
 * `PropertyMultiSelect` loads it when a value is first edited.
 */
export function PropertyMultiSelectField({
  id,
  options,
  value,
  disabled,
  placeholder,
  onCreate,
  onChange,
  action,
  labels,
  onDone,
  'aria-label': ariaLabel,
}: PropertyMultiSelectFieldProps): ReactElement {
  const inline = onDone !== undefined;
  const anchor = useComboboxAnchor();
  const [input, setInput] = useState('');
  const [creating, setCreating] = useState(false);
  const byValue = new Map(options.map((option) => [option.value, option]));
  const typed = input.trim();
  const canCreate =
    onCreate !== undefined &&
    typed !== '' &&
    !options.some(
      (option) => option.label.toLowerCase() === typed.toLowerCase(),
    );
  const items = [
    ...options.map((option) => option.value),
    ...(canCreate ? [CREATE + typed] : []),
  ];
  const labelOf = (item: string): string =>
    item.startsWith(CREATE)
      ? labels.createNamed.replaceAll('{name}', () => item.slice(CREATE.length))
      : (byValue.get(item)?.label ?? item);
  const change = async (next: string[]): Promise<void> => {
    const created = next.find((item) => item.startsWith(CREATE));
    const kept = next.filter((item) => !item.startsWith(CREATE));
    if (!created || !onCreate) {
      onChange(kept);
      return;
    }
    setCreating(true);
    try {
      const newId = await onCreate(created.slice(CREATE.length));
      onChange(newId ? [...kept, newId] : kept);
      setInput('');
    } finally {
      setCreating(false);
    }
  };
  return (
    <Combobox
      multiple
      autoHighlight
      items={items}
      value={[...value]}
      disabled={disabled || creating}
      itemToStringLabel={labelOf}
      inputValue={input}
      onInputValueChange={setInput}
      // Escape with the options closed would clear every chosen value (Base UI's default); it only leaves the field
      // here, so a stray key never empties it (application addition).
      onValueChange={(next: string[], details) => {
        if (details.reason === 'escape-key') return;
        void change(next);
      }}
      // Inline, the options open as editing starts, and closing them ends editing.
      defaultOpen={inline}
      onOpenChange={(open) => {
        if (!open && !creating) onDone?.();
      }}
    >
      <ComboboxChips
        ref={anchor}
        data-editing={inline ? '' : undefined}
        className={cn('relative min-h-7 py-0.5', action ? 'pr-7' : undefined)}
      >
        <ComboboxValue>
          {value.map((item) => (
            <ComboboxChip key={item}>
              {byValue.get(item)?.render ?? labelOf(item)}
            </ComboboxChip>
          ))}
        </ComboboxValue>
        <ComboboxChipsInput
          id={id}
          autoFocus={inline}
          aria-label={ariaLabel}
          className='min-w-16'
          // Typing narrows the options: said beside the chips too, or the field looks as if it only takes a click.
          placeholder={
            value.length === 0 && placeholder ? placeholder : labels.search
          }
        />
        {action ? (
          // Its own control: pressing it neither focuses the search nor opens the options.
          <span
            className='absolute top-px right-0.5 flex items-center'
            onPointerDown={(event) => event.stopPropagation()}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
          >
            {action}
          </span>
        ) : null}
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>{labels.noOptions}</ComboboxEmpty>
        <ComboboxList>
          {(item: string) => (
            <ComboboxItem
              key={item}
              value={item}
              disabled={byValue.get(item)?.disabled}
            >
              {byValue.get(item)?.render ?? labelOf(item)}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
