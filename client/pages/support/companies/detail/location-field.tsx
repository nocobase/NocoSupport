import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useRef, useState } from 'react';

import { FadingText } from '#components/long-text';
import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#components/ui/popover';
import { Textarea } from '#components/ui/textarea';

import { EmptyValue } from '../../empty-value.js';

import { RowError } from '../../inline-fields.js';
import type { Company } from '../../types.js';
import { RegionPicker } from '../../region-picker.js';
import { useRegions } from '../../use-regions.js';
import { useSubdivisions } from '../../use-subdivisions.js';
import { useCompanyDefaults } from '../use-company-defaults.js';

export interface LocationValues {
  readonly country: string | null;
  readonly state: string | null;
  readonly city: string | null;
  readonly address: string | null;
}

/**
 * A company's location on one row, as NocoCRM shows it: the region on the first line as the reader's language writes
 * it ("Suzhou, Jiangsu, China"; 中国 江苏省 苏州市), the street address muted under it. A click opens a pop-up with the
 * country, state, city and address, saved together when it closes; Escape leaves them as they were.
 */
export function LocationField({
  id,
  label,
  company,
  editable,
  error,
  onSave,
}: {
  readonly id: string;
  readonly label: string;
  readonly company: Pick<Company, 'country' | 'state' | 'city' | 'address'>;
  readonly editable: boolean;
  /** Why the last save was refused; the pop-up stays open meanwhile. */
  readonly error?: string;
  /** Saves the changed location; `false` keeps the pop-up open with what was typed. */
  readonly onSave: (values: LocationValues) => Promise<boolean>;
}): ReactElement {
  const { t } = useTranslation();
  const { countryFirst } = useCompanyDefaults();
  const regions = useRegions();
  const current: LocationValues = {
    country: company.country,
    state: company.state,
    city: company.city,
    address: company.address,
  };
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(current);
  const [saving, setSaving] = useState(false);
  const firstRef = useRef<HTMLInputElement>(null);
  const shownStates = useSubdivisions(company.country);
  // The provinces of the country being chosen, for the pop-up.
  const draftStates = useSubdivisions(draft.country);

  const parts = [
    company.city,
    company.state ? shownStates.nameOf(company.state) : null,
    company.country ? regions.nameOf(company.country) : null,
  ].filter((part): part is string => Boolean(part));
  const region = countryFirst ? parts.reverse().join(' ') : parts.join(', ');
  const blank = !region && !company.address;
  const shown = blank ? (
    <EmptyValue />
  ) : (
    <>
      {region ? <span className='block'>{region}</span> : null}
      {company.address ? (
        // As the column's other long texts read: two lines, fading out while there is more; the whole in the pop-up.
        <FadingText lines={2} className='text-muted-foreground'>
          {company.address}
        </FadingText>
      ) : null}
    </>
  );

  if (!editable)
    return (
      <div id={id} className='py-1 break-words'>
        {shown}
      </div>
    );

  const trim = (value: string | null) => value?.trim() || null;
  const changed = (['country', 'state', 'city', 'address'] as const).filter(
    (key) => trim(draft[key]) !== trim(current[key]),
  );
  async function finish(): Promise<void> {
    if (saving) return;
    if (changed.length === 0) {
      setOpen(false);
      return;
    }
    setSaving(true);
    const saved = await onSave({
      country: draft.country,
      state: stateCode(draft.state),
      city: trim(draft.city),
      address: trim(draft.address),
    });
    setSaving(false);
    if (saved) setOpen(false);
  }
  // The province as a code of the chosen country. One written as text before provinces were chosen from a list is
  // matched by its name, else left out.
  function stateCode(value: string | null): string | null {
    const typed = trim(value);
    if (!typed || !draft.country) return null;
    // Before the list arrives, the province stays as it was.
    if (draftStates.options.length === 0)
      return draft.country === current.country ? typed : null;
    return (
      draftStates.options.find(
        (option) => option.value === typed || option.label === typed,
      )?.value ?? null
    );
  }
  const onEnter = (event: { key: string; preventDefault: () => void }) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void finish();
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        if (next) {
          setDraft(current);
          setOpen(true);
          return;
        }
        // As an inline value: Escape leaves it as it was; any other way out saves, staying open until it can.
        if (details.reason === 'escape-key') {
          setOpen(false);
          return;
        }
        void finish();
      }}
    >
      <PopoverTrigger
        id={id}
        nativeButton={false}
        render={<div />}
        aria-label={label}
        className='-mx-2 block min-h-7 cursor-text rounded-md px-2 py-1 text-left break-words transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring'
      >
        {shown}
      </PopoverTrigger>
      <PopoverContent
        // Beside the side column, toward the page's middle.
        side='left'
        align='start'
        sideOffset={8}
        className='w-80 gap-3 p-3'
        initialFocus={firstRef}
      >
        <div className='grid gap-1.5'>
          <Label htmlFor={`${id}-country`}>
            {t('companies.fields.country')}
          </Label>
          <RegionPicker
            id={`${id}-country`}
            inputRef={firstRef}
            options={regions.options}
            value={draft.country}
            onChange={(value) =>
              setDraft((before) => ({
                ...before,
                country: value,
                // Another country's provinces are not this one's.
                state: value === before.country ? before.state : null,
              }))
            }
          />
        </div>
        <div className='grid grid-cols-2 gap-2'>
          <div className='grid gap-1.5'>
            <Label htmlFor={`${id}-state`}>{t('companies.fields.state')}</Label>
            {/* Chosen from the country's provinces, once the country is chosen. */}
            <RegionPicker
              id={`${id}-state`}
              options={draftStates.options}
              value={stateCode(draft.state)}
              disabled={draftStates.options.length === 0}
              onChange={(value) =>
                setDraft((before) => ({ ...before, state: value }))
              }
            />
          </div>
          <div className='grid gap-1.5'>
            <Label htmlFor={`${id}-city`}>{t('companies.fields.city')}</Label>
            <Input
              id={`${id}-city`}
              value={draft.city ?? ''}
              maxLength={100}
              onChange={(event) =>
                setDraft((before) => ({ ...before, city: event.target.value }))
              }
              onKeyDown={onEnter}
            />
          </div>
        </div>
        <div className='grid gap-1.5'>
          <Label htmlFor={`${id}-address`}>
            {t('companies.fields.address')}
          </Label>
          {/* Of several lines if need be: Enter breaks the line, Cmd/Ctrl+Enter saves. */}
          <Textarea
            id={`${id}-address`}
            rows={2}
            value={draft.address ?? ''}
            maxLength={255}
            className='min-h-0 resize-none'
            onChange={(event) =>
              setDraft((before) => ({ ...before, address: event.target.value }))
            }
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                void finish();
              }
            }}
          />
        </div>
        <RowError message={error} />
      </PopoverContent>
    </Popover>
  );
}
