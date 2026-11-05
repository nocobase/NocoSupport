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
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '#components/ui/combobox';
import { InputGroupAddon } from '#components/ui/input-group';
import { cn } from 'cn';

import { statusOf } from './errors.js';
import type { Named } from './types.js';

export interface RemotePickerProps {
  readonly id?: string;
  /** The form field it fills, so a failed submission can find it and move focus there. */
  readonly name?: string;
  /** The options endpoint, such as `supportAssignees` or `companyOptions`; it takes the typed text as `q`. */
  readonly path: string;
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

/**
 * A record picked by name from an endpoint that searches (form.md "Choosing a related record"): the typed text goes
 * to the endpoint as `q` about 300ms after the last keystroke, and the chosen record stays among the options so its
 * name keeps showing. The endpoints answer one short page (the people or the active companies matching the text).
 */
export function RemotePicker({
  id,
  name,
  path,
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
  const api = useApiClient();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [reloadCount, setReloadCount] = useState(0);
  const [result, setResult] = useState<{
    readonly key: string;
    readonly options?: Named[];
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
  const found = result?.options ?? [];
  const options =
    value && !found.some((option) => option.id === value.id)
      ? [value, ...found]
      : found;

  if (statusOf(error) === 401) return <SessionExpiredAlert />;
  if (error) {
    // The control has no list to show the failure in, so it explains it in its place (guideline S4).
    const forbidden = statusOf(error) === 403;
    return (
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
    );
  }

  return (
    <Combobox
      items={options}
      value={value}
      // The endpoint has already matched the text; filtering again in the browser would hide nothing new.
      filter={null}
      disabled={disabled}
      onValueChange={(item: Named | null) => onChange(item)}
      onInputValueChange={(text, details) => {
        // Only typing searches: picking an option fills the input with its name, which is no new search.
        if (
          details.reason !== 'input-change' &&
          details.reason !== 'input-clear'
        )
          return;
        setQuery(text);
        window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(
          () => setDebounced(text.trim()),
          300,
        );
      }}
      itemToStringLabel={(item: Named) => item.name}
      isItemEqualToValue={(item: Named, current: Named) =>
        item.id === current.id
      }
    >
      <ComboboxInput
        id={id}
        data-field-path={name}
        className={cn('w-full', className)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        aria-busy={loading || query.trim() !== debounced}
        onBlur={onBlur}
        disabled={disabled}
        showClear={value !== null}
      >
        {value && mark ? (
          <InputGroupAddon align='inline-start'>{mark(value)}</InputGroupAddon>
        ) : null}
      </ComboboxInput>
      <ComboboxContent>
        <ComboboxEmpty>
          {loading ? t('status.loading') : t('support.picker.empty')}
        </ComboboxEmpty>
        <ComboboxList>
          {(item: Named) => (
            <ComboboxItem key={item.id} value={item}>
              {mark?.(item)}
              {item.name}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
