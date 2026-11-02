import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useRef, useState } from 'react';

import { FadingText } from '#components/long-text';
import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#components/ui/popover';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Textarea } from '#components/ui/textarea';

import { RowError } from '../../inline-fields.js';
import type { Company } from '../../types.js';
import { useRegions } from '../../use-regions.js';

const NONE = '__none__';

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
  const { locale } = useLocale();
  const regions = useRegions();
  const zh = locale.startsWith('zh');
  const current: LocationValues = {
    country: company.country,
    state: company.state,
    city: company.city,
    address: company.address,
  };
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(current);
  const [saving, setSaving] = useState(false);
  const firstRef = useRef<HTMLButtonElement>(null);

  const parts = [
    company.city,
    company.state,
    company.country ? regions.nameOf(company.country) : null,
  ].filter((part): part is string => Boolean(part));
  const region = (zh ? [...parts].reverse() : parts).join(zh ? ' ' : ', ');
  const blank = !region && !company.address;
  const shown = blank ? (
    <span data-placeholder='' className='text-muted-foreground'>
      —
    </span>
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
      state: trim(draft.state),
      city: trim(draft.city),
      address: trim(draft.address),
    });
    setSaving(false);
    if (saved) setOpen(false);
  }
  const onEnter = (event: { key: string; preventDefault: () => void }) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    void finish();
  };

  const countries = [
    { value: NONE, label: t('support.none') },
    ...regions.options,
  ];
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
          <Select
            items={countries}
            value={draft.country ?? NONE}
            onValueChange={(value: string | null) =>
              setDraft((before) => ({
                ...before,
                country: !value || value === NONE ? null : value,
              }))
            }
          >
            <SelectTrigger
              ref={firstRef}
              id={`${id}-country`}
              className='w-full'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {countries.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        <div className='grid grid-cols-2 gap-2'>
          <div className='grid gap-1.5'>
            <Label htmlFor={`${id}-state`}>{t('companies.fields.state')}</Label>
            <Input
              id={`${id}-state`}
              value={draft.state ?? ''}
              maxLength={100}
              onChange={(event) =>
                setDraft((before) => ({ ...before, state: event.target.value }))
              }
              onKeyDown={onEnter}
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
