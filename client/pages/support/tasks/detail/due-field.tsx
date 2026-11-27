import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { CalendarIcon } from 'lucide-react';
import { type ReactElement, useRef, useState } from 'react';

import { Button } from '#components/ui/button';
import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import { PencilButton } from '#components/property-fields';
import {
  Popover,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '#components/ui/popover';
import { Spinner } from '#components/ui/spinner';
import { cn } from 'cn';

import { EmptyValue } from '../../empty-value.js';

import { changedRecord, statusOf, violatedFields } from '../../errors.js';
import { useNow } from '../../tickets/columns.js';
import { useTicketFormat } from '../../tickets/format.js';
import {
  type DueErrors,
  type DueValue,
  dueErrorsOf,
  dueText,
  dueTitle,
  dueValueOf,
  readDue,
} from '../due.js';
import { DueInput } from '../due-input.js';
import { isOverdue, type TaskDetail } from '../types.js';
import { Hint } from '#components/hint';

const ID = 'task-card-due';

/**
 * The Due time row (design §3.11): the due time as text, red once overdue, edited in a popover anchored to it — a temporary
 * panel, out of the URL — opened by a double-click, Enter or F2 like the card's other values (T2.5).
 */
export function TaskDueField({
  task,
  editable,
  onSaved,
  onNotFound,
}: {
  readonly task: TaskDetail;
  readonly editable: boolean;
  readonly onSaved: (task: TaskDetail) => void;
  readonly onNotFound: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const now = useNow();
  const valueRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<DueValue>(() => dueValueOf(task.dueAt));
  const [errors, setErrors] = useState<DueErrors>({});
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [saving, setSaving] = useState(false);

  const focusValue = (): void => {
    requestAnimationFrame(() => valueRef.current?.focus());
  };
  function start(): void {
    setValue(dueValueOf(task.dueAt));
    setErrors({});
    setChecking(false);
    setFailure(undefined);
    setOpen(true);
  }
  function finish(): void {
    setOpen(false);
    focusValue();
  }

  async function save(): Promise<void> {
    const read = readDue(value, t);
    if ('errors' in read) {
      setErrors(read.errors);
      setChecking(true);
      // Focus goes to the first invalid input (§3.11 rule 3): a day of the calendar, else the time.
      // Looked up after the errors render: the calendar's day under focus is the one it keeps (its roving
      // tabindex), so the date error lands on a day that stays focused.
      const date = Boolean(read.errors.date);
      requestAnimationFrame(() => {
        const days = [
          ...document.querySelectorAll<HTMLElement>(
            `#${ID}-form [data-slot="calendar"] button[data-day]:not([disabled])`,
          ),
        ];
        const target = date
          ? (days.find((day) => day.tabIndex === 0) ?? days[0])
          : document.getElementById(`${ID}-input-time`);
        target?.focus();
      });
      return;
    }
    if (read.iso === task.dueAt) {
      finish();
      return;
    }
    setSaving(true);
    setFailure(undefined);
    try {
      const { data } = await api.request<{ data: TaskDetail }>({
        path: `tasks/${encodeURIComponent(task.id)}`,
        method: 'PATCH',
        json: { version: task.version, dueAt: read.iso },
      });
      onSaved(data);
      toaster.show({
        type: 'success',
        title: read.iso
          ? t('tasks.duePopover.saved', {
              number: t('tasks.numberLabel', { number: data.number }),
              title: data.title,
            })
          : t('tasks.duePopover.cleared', {
              number: t('tasks.numberLabel', { number: data.number }),
              title: data.title,
            }),
      });
      finish();
    } catch (error: unknown) {
      const latest = changedRecord<TaskDetail>(error);
      if (latest) {
        // Someone changed the task meanwhile: show theirs and say so (R1).
        onSaved(latest);
        toaster.show({ type: 'error', title: t('support.saveError.changed') });
        finish();
      } else if (statusOf(error) === 404) {
        setOpen(false);
        onNotFound();
      } else if (violatedFields(error).includes('dueAt')) {
        setChecking(true);
        setErrors({ date: t('tasks.dueInput.dateRequired') });
      } else
        setFailure(
          statusOf(error) === 403
            ? t('support.saveError.forbidden')
            : t('tasks.duePopover.failed'),
        );
    } finally {
      setSaving(false);
    }
  }

  // Overdue shows in the time's colour alone, with the word for screen readers, as on a task's row.
  const overdue = isOverdue(task, now);
  const text = task.dueAt ? (
    <Hint
      text={dueTitle(format, task.dueAt)}
      render={
        <time
          dateTime={task.dueAt}
          className={cn(overdue && 'text-destructive')}
        />
      }
    >
      {dueText(format, task.dueAt)}
      {overdue ? (
        <span className='sr-only'> {t('tasks.due.overdue')}</span>
      ) : null}
    </Hint>
  ) : (
    <EmptyValue />
  );

  return (
    <>
      <Popover
        open={open}
        onOpenChange={(next) => {
          // A single click asks to open: ignored, so the words stay selectable; the value's double-click, Enter or
          // F2 opens it like the card's other values. Esc and a click outside close it unsaved.
          if (!next && !saving) finish();
        }}
      >
        <PopoverTrigger
          nativeButton={false}
          render={
            <div
              ref={valueRef}
              id={ID}
              role={editable ? 'button' : undefined}
              tabIndex={editable ? 0 : undefined}
              aria-label={editable ? t('tasks.duePopover.title') : undefined}
              // Marked as the card's other editable values are, so the row's pencil takes the row's shade.
              data-inline-editable={editable ? '' : undefined}
              data-editing={open ? '' : undefined}
              className={cn(
                '-mx-2 min-h-7 rounded-md px-2 py-1 break-words select-text',
                editable &&
                  'cursor-text transition-colors group-hover/row:bg-hover',
              )}
              onDoubleClick={
                editable
                  ? () => {
                      window.getSelection()?.removeAllRanges();
                      start();
                    }
                  : undefined
              }
              onKeyDown={
                editable
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === 'F2') {
                        event.preventDefault();
                        start();
                      }
                    }
                  : undefined
              }
            />
          }
        >
          {text}
        </PopoverTrigger>
        {/* The primitive's PopoverContent, composed here for its positioner's collision avoidance: above or below the
          value only. Without it, where neither has room (low in a dialog) the popover moved beside the row's far end,
          away from the value. A month and the time taller than the room there scroll within it. */}
        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Positioner
            side='bottom'
            align='start'
            sideOffset={4}
            collisionAvoidance={{
              side: 'flip',
              align: 'shift',
              fallbackAxisSide: 'none',
            }}
            className='isolate z-50'
          >
            <PopoverPrimitive.Popup
              data-slot='popover-content'
              className='z-50 flex max-h-(--available-height) w-auto max-w-[calc(100vw-2rem)] origin-(--transform-origin) flex-col gap-2.5 overflow-y-auto rounded-lg bg-popover p-2.5 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95'
            >
              <PopoverHeader>
                <PopoverTitle className='inline-flex items-center gap-2'>
                  <CalendarIcon className='size-4' />
                  {t('tasks.duePopover.title')}
                </PopoverTitle>
              </PopoverHeader>
              <form
                id={`${ID}-form`}
                noValidate
                className='flex flex-col gap-3'
                onSubmit={(event) => {
                  event.preventDefault();
                  void save();
                }}
              >
                <DueInput
                  idPrefix={`${ID}-input`}
                  value={value}
                  errors={errors}
                  now={now}
                  inlineCalendar
                  showClear={false}
                  // Only a task still to do shows as overdue (`isOverdue`).
                  done={task.status !== 'todo'}
                  onChange={(next) => {
                    setValue(next);
                    if (checking) setErrors(dueErrorsOf(next, t));
                  }}
                />
                {failure ? (
                  <p role='alert' className='text-sm text-destructive'>
                    {failure}
                  </p>
                ) : null}
                {/* Footer: ghost Clear · outline Cancel · Save (design §3.11). */}
                <div className='flex justify-end gap-2'>
                  <Button
                    type='button'
                    variant='ghost'
                    size='sm'
                    // Its words on the content's left edge, as the fields above: the padding hangs outside it.
                    className='mr-auto -ml-2.5'
                    disabled={saving || (!value.date && !value.time)}
                    onClick={() => {
                      const next = { date: undefined, time: '' };
                      setValue(next);
                      if (checking) setErrors(dueErrorsOf(next, t));
                    }}
                  >
                    {t('tasks.dueInput.clear')}
                  </Button>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    disabled={saving}
                    onClick={finish}
                  >
                    {t('actions.cancel')}
                  </Button>
                  <Button type='submit' size='sm' disabled={saving}>
                    {saving ? <Spinner data-icon='inline-start' /> : null}
                    {t('actions.save')}
                  </Button>
                </div>
              </form>
            </PopoverPrimitive.Popup>
          </PopoverPrimitive.Positioner>
        </PopoverPrimitive.Portal>
      </Popover>
      {/* As on the card's other values: the pencil at the row's end opens the editor at one click. */}
      {editable && !open ? (
        <PencilButton label={t('tasks.duePopover.title')} onClick={start} />
      ) : null}
    </>
  );
}
