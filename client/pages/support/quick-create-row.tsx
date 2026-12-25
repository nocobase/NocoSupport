import { Maximize2Icon, PlusIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';

import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';

/**
 * A list's New row, as New task heads the task list: above the column titles, which stay with the rows, a quiet plus and the action's name, which
 * opens the form in its place (`QuickCreateFrame`).
 */
export function QuickCreateRow({
  label,
  onApproach,
  onOpen,
}: {
  readonly label: string;
  /** The button is pointed at or focused, so the form may be opened next: the time to load it. */
  readonly onApproach?: () => void;
  readonly onOpen: () => void;
}): ReactElement {
  return (
    // Where the column titles would start: ruled above and below, parted from the heading as they are; the titles under
    // it drop their own top rule (`RowTitles`).
    <div
      data-slot='quick-create'
      className='-mx-4 sm:-mx-6 flex h-12 shrink-0 items-center border-y px-4 sm:px-6 md:-mx-8 md:-mt-4 md:px-8'
    >
      <Button
        variant='ghost'
        // Pulled left by its padding so the plus stays on the rows' left edge.
        className='-ml-2 font-medium text-muted-foreground hover:bg-tint'
        onPointerEnter={onApproach}
        onFocus={onApproach}
        onClick={onOpen}
      >
        <PlusIcon data-icon='inline-start' />
        {label}
      </Button>
    </div>
  );
}

/**
 * The New row opened, laid out as a new task's: the record's mark and its name on the first line, with no box; the
 * fields under it in one row on the tint, each keeping a field's white; More fields, Cancel and Create at that row's end.
 */
export function QuickCreateFrame({
  label,
  mark,
  title,
  fields,
  saving,
  onMore,
  onCancel,
  onCreate,
}: {
  readonly label: string;
  readonly mark: ReactNode;
  /** The name's bare input, and its counter after it. Without one (a record with no name to type), all on one line. */
  readonly title?: ReactNode;
  readonly fields: ReactNode;
  readonly saving: boolean;
  /** Opens the full create dialog with what is written here, for the particulars this row leaves out. */
  readonly onMore?: () => void;
  readonly onCancel: () => void;
  readonly onCreate: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const oneLine = title === undefined;
  return (
    <div
      role='group'
      aria-label={label}
      data-slot='quick-create'
      className={cn(
        '-mx-4 sm:-mx-6 flex gap-2 border-y bg-tint px-4 sm:px-6 py-3 md:-mx-8 md:-mt-4 md:px-8',
        oneLine ? 'items-start gap-3' : 'flex-col',
      )}
    >
      {oneLine ? (
        // As tall as the fields' first line, so the mark stays beside it when the buttons wrap under the fields.
        <span className='flex h-8 shrink-0 items-center'>{mark}</span>
      ) : (
        <div className='flex min-h-7 items-center gap-3'>
          {mark}
          {title}
        </div>
      )}
      <div
        className={cn(
          'flex min-w-0 flex-wrap items-start gap-2 [&_[data-slot=input-group]]:bg-background [&_[data-slot=input]]:bg-background [&_[data-slot=select-trigger]]:bg-background',
          oneLine ? 'flex-1 items-center' : 'pl-7',
        )}
      >
        {fields}
        <div className='ml-auto flex shrink-0 items-center gap-2 self-start'>
          {onMore ? (
            <Button
              type='button'
              variant='ghost'
              className='text-muted-foreground'
              disabled={saving}
              onClick={onMore}
            >
              <Maximize2Icon data-icon='inline-start' />
              {t('support.moreFields')}
            </Button>
          ) : null}
          <Button
            type='button'
            variant='ghost'
            disabled={saving}
            onClick={onCancel}
          >
            {t('actions.cancel')}
          </Button>
          <Button type='button' disabled={saving} onClick={onCreate}>
            {saving ? <Spinner data-icon='inline-start' /> : null}
            {t('actions.create')}
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * The bare name input of an opened New row, as a new task's title is: the group is its frame. 16px below md, as the
 * inputs are: a phone's browser zooms the page into a field whose text is smaller as it takes focus.
 */
export const QUICK_CREATE_TITLE =
  'min-w-0 flex-1 bg-transparent text-base font-medium outline-none md:text-sm placeholder:font-normal placeholder:text-muted-foreground';
