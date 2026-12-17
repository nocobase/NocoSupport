import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type ReactElement,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';

import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Button } from '#components/ui/button';
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from '#components/ui/combobox';
import { InputGroupAddon } from '#components/ui/input-group';
import { cn } from 'cn';

import { statusOf } from './errors.js';
import type { Named } from './types.js';

/** A heading and its options, the shape the combobox takes for a grouped list. */
interface OptionGroup {
  readonly value: string;
  readonly items: CodedOption[];
}

function groupOptions(
  options: readonly CodedOption[],
  groupOf: (item: CodedOption) => string,
): OptionGroup[] {
  const groups = new Map<string, CodedOption[]>();
  for (const option of options) {
    const key = groupOf(option);
    groups.set(key, [...(groups.get(key) ?? []), option]);
  }
  return [...groups].map(([value, items]) => ({ value, items }));
}

/** A record that may have a short code to read apart from its name, such as a ticket's number. */
export interface CodedOption extends Named {
  readonly code?: string;
  /** A mark after the code, before the name, such as the integration a task follows. */
  readonly lead?: ReactNode;
  /** What qualifies it at the row's end in the list, such as a status. */
  readonly trailing?: ReactNode;
  /** Shown but not to be chosen, with its `trailing` saying why, such as a ticket merged into another. */
  readonly disabled?: boolean;
}

/**
 * Room at an option's end for the chosen mark only on a chosen option: the primitive keeps it on every row, which left
 * a wide gap after a status at the end of one that is not chosen. `aria-selected`, as the theme's `data-selected`
 * variant wants `="true"` and Base UI writes the attribute empty.
 */
const ITEM_ROOM = 'pr-2 aria-selected:pr-8';

/** The whole of an option, in one line of text: for typing, for a tooltip. */
function optionLabel(item: CodedOption): string {
  return item.code ? `${item.code} ${item.name}` : item.name;
}

/** A code quieter than the name, in figures of one width so the names start in line; the name gives way when long. */
function OptionText({ item }: { readonly item: CodedOption }): ReactElement {
  return (
    <>
      {item.code ? (
        <span className='shrink-0 font-normal text-muted-foreground tabular-nums'>
          {item.code}
        </span>
      ) : null}
      {item.lead}
      <span className='min-w-0 truncate'>{item.name}</span>
    </>
  );
}

export interface RemotePickerProps {
  readonly id?: string;
  /** The form field it fills, so a failed submission can find it and move focus there. */
  readonly name?: string;
  /** The options endpoint, such as `supportAssignees` or `companyOptions`; it takes the typed text as `q`. */
  readonly path: string;
  /** When the record supplies the complete list, search only these options without calling the endpoint. */
  readonly options?: readonly Named[];
  /** Fixed parameters sent with every search, such as the `companyId` contacts belong to. */
  readonly query?: Readonly<Record<string, string>>;
  /** The chosen record, with its name, so it shows before any search has run. */
  readonly value: Named | null;
  readonly onChange: (value: Named | null) => void;
  readonly onBlur?: () => void;
  readonly placeholder: string;
  readonly invalid?: boolean;
  readonly disabled?: boolean;
  readonly className?: string;
  readonly 'aria-label'?: string;
  /**
   * Turns one row the endpoint answers into the option it shows, for an endpoint whose rows are not `{ id, name }`
   * (such as tasks by title, or tickets by number and title). Read when the answer arrives, so it may be inline.
   */
  readonly toOption?: (row: never) => Named;
  /** What marks a record beside its name, in the list and once chosen (`option-marks.tsx`). */
  readonly mark?: (option: Named) => ReactNode;
}

/** What both pickers search with: the typed text, sent about 300ms after the last keystroke, and the answer. */
function useRemoteSearch({
  path,
  fixedQuery,
  toOption,
  disabled,
}: {
  readonly path: string;
  readonly fixedQuery?: Readonly<Record<string, string>>;
  readonly toOption?: (row: never) => CodedOption;
  readonly disabled: boolean;
}) {
  const { t } = useTranslation();
  const api = useApiClient();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [reloadCount, setReloadCount] = useState(0);
  const [result, setResult] = useState<{
    readonly key: string;
    readonly options?: CodedOption[];
    readonly error?: unknown;
  }>();
  const timerRef = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timerRef.current), []);
  const toOptionRef = useRef(toOption);
  useEffect(() => {
    toOptionRef.current = toOption;
  }, [toOption]);

  // The fixed parameters as one string, so a query object written inline does not search again on every render.
  const fixed = JSON.stringify(fixedQuery ?? {});
  const requestKey = `${fixed}:${debounced}:${reloadCount}`;
  useEffect(() => {
    // A disabled picker shows its value only: it has nothing to search yet (a contact before its company).
    if (disabled) return;
    const controller = new AbortController();
    const key = `${fixed}:${debounced}:${reloadCount}`;
    const extra = JSON.parse(fixed) as Record<string, string>;
    api
      .request<{ data: never[] }>({
        path,
        query: debounced ? { ...extra, q: debounced } : extra,
        signal: controller.signal,
      })
      .then(
        ({ data }) => {
          const map = toOptionRef.current;
          if (!controller.signal.aborted)
            setResult({
              key,
              options: map ? data.map((row) => map(row)) : data,
            });
        },
        (error: unknown) => {
          if (!controller.signal.aborted) setResult({ key, error });
        },
      );
    return () => controller.abort();
  }, [api, path, fixed, debounced, reloadCount, disabled]);

  const loading = result?.key !== requestKey;
  const error = loading ? undefined : result?.error;
  // The control has no list to show a failure in, so it explains it in its place (guideline S4).
  const forbidden = statusOf(error) === 403;
  const failure =
    statusOf(error) === 401 ? (
      <SessionExpiredAlert />
    ) : error ? (
      <div
        role='alert'
        className='flex flex-wrap items-center gap-2 text-sm text-destructive'
      >
        <span>
          {forbidden
            ? t('support.error.forbidden')
            : t('support.picker.loadFailed')}
        </span>
        {forbidden ? null : (
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() => setReloadCount((count) => count + 1)}
          >
            {t('status.retry')}
          </Button>
        )}
      </div>
    ) : null;
  return {
    found: result?.options ?? [],
    loading,
    /** The typed text is not what the answer is for yet. */
    query: query.trim() !== debounced,
    failure,
    typed: (text: string, details: { readonly reason: string }) => {
      // Only typing searches: picking an option fills the input with its name, which is no new search.
      if (details.reason !== 'input-change' && details.reason !== 'input-clear')
        return;
      setQuery(text);
      window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(
        () => setDebounced(text.trim()),
        300,
      );
    },
  };
}

/**
 * A record picked by name from an endpoint that searches (form.md "Choosing a related record"): the typed text goes
 * to the endpoint as `q` about 300ms after the last keystroke, and the chosen record stays among the options so its
 * name keeps showing. The endpoints answer one short page (the people or the active companies matching the text).
 */
export function RemotePicker({
  id,
  name,
  path,
  options: fixedOptions,
  query: fixedQuery,
  value,
  onChange,
  onBlur,
  placeholder,
  invalid = false,
  disabled = false,
  className,
  'aria-label': ariaLabel,
  toOption,
  mark,
}: RemotePickerProps): ReactElement {
  const { t } = useTranslation();
  const search = useRemoteSearch({
    path,
    fixedQuery,
    toOption,
    disabled: disabled || fixedOptions !== undefined,
  });
  const { found, loading, query, typed, failure } = search;
  const fieldRef = useRef<HTMLDivElement>(null);
  const options =
    value && !found.some((option) => option.id === value.id)
      ? [value, ...found]
      : found;

  if (!fixedOptions && failure) return failure;

  return (
    <Combobox
      items={fixedOptions ?? options}
      value={value}
      // Only remote results have already been filtered.
      filter={fixedOptions ? undefined : null}
      disabled={disabled}
      onValueChange={(item: Named | null) => onChange(item)}
      onInputValueChange={fixedOptions ? undefined : typed}
      itemToStringLabel={(item: Named) => item.name}
      isItemEqualToValue={(item: Named, current: Named) =>
        item.id === current.id
      }
    >
      {/* No box of its own: it only finds the field for the menu to line up with. */}
      <div ref={fieldRef} className='contents'>
        <ComboboxInput
          id={id}
          data-field-path={name}
          className={cn('w-full', className)}
          placeholder={placeholder}
          aria-label={ariaLabel}
          aria-invalid={invalid || undefined}
          aria-busy={!fixedOptions && (loading || query)}
          onBlur={onBlur}
          // Entering a field that shows a choice selects its text, so typing searches anew instead of editing the name.
          // After the click has placed the caret, which would otherwise undo the selection.
          onFocus={(event) => {
            const input = event.currentTarget;
            requestAnimationFrame(() => input.select());
          }}
          disabled={disabled}
          // Nothing to clear in a field that cannot change.
          showClear={value !== null && !disabled}
        >
          {value && mark ? (
            <InputGroupAddon align='inline-start'>
              {mark(value)}
            </InputGroupAddon>
          ) : null}
        </ComboboxInput>
      </div>
      {/* The whole field, not its text box: a mark before the text would leave the menu narrower and off to the right. */}
      <ComboboxContent
        anchor={() => fieldRef.current?.firstElementChild ?? null}
      >
        <ComboboxEmpty>
          {!fixedOptions && loading
            ? t('status.loading')
            : t('support.picker.empty')}
        </ComboboxEmpty>
        <ComboboxList>
          {(item: Named) => (
            <ComboboxItem
              key={item.id}
              value={item}
              disabled={(item as CodedOption).disabled}
              className={ITEM_ROOM}
            >
              {mark?.(item)}
              {item.name}
              {(item as CodedOption).trailing}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

/** Several records picked the same way, the chosen ones as chips that stay whatever the search finds. */
export function RemoteMultiPicker({
  id,
  path,
  query: fixedQuery,
  value,
  onChange,
  placeholder,
  invalid = false,
  'aria-label': ariaLabel,
  toOption,
  groupOf,
}: {
  readonly id?: string;
  readonly path: string;
  readonly query?: Readonly<Record<string, string>>;
  readonly value: readonly CodedOption[];
  readonly onChange: (value: CodedOption[]) => void;
  readonly placeholder: string;
  readonly invalid?: boolean;
  readonly 'aria-label'?: string;
  readonly toOption?: (row: never) => CodedOption;
  /** The heading an option's group takes in the list; groups follow the order they first appear in. */
  readonly groupOf?: (item: CodedOption) => string;
}): ReactElement {
  const { t } = useTranslation();
  const anchor = useComboboxAnchor();
  const { found, loading, query, typed, failure } = useRemoteSearch({
    path,
    fixedQuery,
    toOption,
    disabled: false,
  });
  if (failure) return failure;
  const options = [
    ...value.filter((chosen) => !found.some((item) => item.id === chosen.id)),
    ...found,
  ];
  const groups = groupOf ? groupOptions(options, groupOf) : null;
  const item = (option: CodedOption): ReactElement => (
    <ComboboxItem
      key={option.id}
      value={option}
      title={optionLabel(option)}
      disabled={option.disabled}
      className={ITEM_ROOM}
    >
      <OptionText item={option} />
      {option.trailing}
    </ComboboxItem>
  );
  return (
    <Combobox
      multiple
      items={groups ?? options}
      value={[...value]}
      // The endpoint has already matched the text; filtering again in the browser would hide nothing it found.
      filter={null}
      onValueChange={(next: CodedOption[]) => onChange(next)}
      onInputValueChange={typed}
      itemToStringLabel={optionLabel}
      isItemEqualToValue={(item: CodedOption, current: CodedOption) =>
        item.id === current.id
      }
    >
      <ComboboxChips ref={anchor} className='w-full'>
        <ComboboxValue>
          {(chosen: CodedOption[]) => (
            <>
              {/* One line each, as long as its title: cut just short of where the field ends, so the search box keeps a
                  place on the last chip's line, the whole of it on hover. */}
              {chosen.map((item) => (
                <ComboboxChip
                  key={item.id}
                  className='max-w-[calc(100%-1.5rem)]'
                  title={optionLabel(item)}
                >
                  <OptionText item={item} />
                </ComboboxChip>
              ))}
              <ComboboxChipsInput
                id={id}
                // Beside chips it takes little room until it is typed in, so it adds no empty line under them.
                className={chosen.length ? 'min-w-4 focus:min-w-16' : undefined}
                aria-label={ariaLabel}
                aria-invalid={invalid || undefined}
                aria-busy={loading || query}
                placeholder={chosen.length ? undefined : placeholder}
              />
            </>
          )}
        </ComboboxValue>
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>
          {loading ? t('status.loading') : t('support.picker.empty')}
        </ComboboxEmpty>
        <ComboboxList>
          {groups
            ? (group: OptionGroup) => (
                <ComboboxGroup key={group.value} items={group.items}>
                  <ComboboxLabel>{group.value}</ComboboxLabel>
                  <ComboboxCollection>{item}</ComboboxCollection>
                </ComboboxGroup>
              )
            : item}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
