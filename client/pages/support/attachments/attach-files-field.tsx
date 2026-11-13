import { useTranslation } from '@nocobase/i18n/client';
import { PaperclipIcon } from 'lucide-react';
import { type ReactElement, type ReactNode, useId, useRef } from 'react';

import {
  type PendingAttachment,
  PendingAttachments,
} from '#components/attachment-list';
import { Button } from '#components/ui/button';
import { cn } from 'cn';

import { useAttachmentLabels, useAttachmentLocale } from './format.js';
import type { PendingFiles } from './use-pending-files.js';

/**
 * The add control and the files waiting to go with a send (design §3.1): Attach files, the chips, who will see them and what
 * was not added, with a polite live region for each upload's result.
 */
export function AttachFilesField({
  pending,
  visibility,
  hideButton = false,
  hideDone = false,
  shownElsewhere,
  addButtonId,
  disabled = false,
}: {
  readonly pending: PendingFiles;
  /** The id of the surface's own Attach files when `hideButton`: focus goes there after the last chip is removed. */
  readonly addButtonId?: string;
  /** Who will see the files, with its icon (the composer's tabs); nothing for a form. */
  readonly visibility?: ReactNode;
  /** The surface shows Attach files itself (beside its send button). */
  readonly hideButton?: boolean;
  /** Uploaded files show where they are used (a description's text): chips only while uploading or failed. */
  readonly hideDone?: boolean;
  /** Uploaded files shown where they are used (a description's text), by id: no chip of their own. */
  readonly shownElsewhere?: ReadonlySet<string>;
  readonly disabled?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const locale = useAttachmentLocale();
  const labels = useAttachmentLabels();
  const id = useId();
  const addId = addButtonId ?? `${id}-add`;
  const listRef = useRef<HTMLDivElement>(null);

  const listed = pending.items.filter(
    (item) =>
      item.status !== 'done' ||
      !(hideDone || (item.record && shownElsewhere?.has(item.record.id))),
  );
  const chips = listed.map((item): PendingAttachment => ({
    key: item.key,
    name: item.name,
    size: item.size,
    done: item.status === 'done',
    thumbnailUrl: null,
    failed: item.status === 'failed' ? (item.reason ?? null) : null,
    retryable: item.retryable,
  }));

  /** Removing moves focus to the next chip's ×, else the previous, else Attach files (A6). */
  const remove = (key: string): void => {
    const index = listed.findIndex((item) => item.key === key);
    const rest = listed.filter((item) => item.key !== key);
    const next = rest[index] ?? rest[index - 1];
    pending.remove(key);
    requestAnimationFrame(() => {
      const target = next
        ? listRef.current?.querySelector<HTMLElement>(
            `[data-remove-key="${CSS.escape(next.key)}"]`,
          )
        : document.getElementById(addId);
      target?.focus();
    });
  };

  const notAdded = pending.notAdded.slice(0, 3);
  const showsVisibility = pending.items.length > 0 && Boolean(visibility);
  const showsRefusals = notAdded.length > 0 || pending.overflow > 0;
  // The limits are not spelled out ahead: a file over them is named, with why, as it is refused.
  const showsTools = !hideButton;
  return (
    <div
      // With nothing to show it takes no room, its live region only heard: no gap left in the form around it.
      className={
        showsVisibility || chips.length > 0 || showsRefusals || showsTools
          ? 'flex min-w-0 flex-col gap-2'
          : 'contents'
      }
      data-slot='attach-files'
    >
      {showsVisibility ? (
        <p className='flex items-center gap-1.5 text-sm text-foreground [&_svg]:size-4'>
          {visibility}
        </p>
      ) : null}
      {chips.length > 0 ? (
        <div ref={listRef}>
          <PendingAttachments
            files={chips}
            onRemove={remove}
            onRetry={pending.retry}
            disabled={disabled || pending.locked}
            locale={locale}
            labels={labels}
          />
        </div>
      ) : null}
      {showsRefusals ? (
        <div
          role='alert'
          className='flex flex-col gap-0.5 text-sm text-destructive'
        >
          {notAdded.map((item) => (
            <p key={item.name}>
              {t('attachments.notAdded', {
                name: item.name,
                reason: item.reason,
              })}
            </p>
          ))}
          {pending.notAdded.length > 3 ? (
            <p>
              {t('attachments.notAddedMore', {
                count: pending.notAdded.length - 3,
              })}
            </p>
          ) : null}
          {pending.overflow > 0 && pending.policy ? (
            <p>
              {t('attachments.tooMany', {
                max: pending.policy.maxFiles,
                count: pending.overflow,
              })}
            </p>
          ) : null}
        </div>
      ) : null}
      {showsTools ? (
        <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
          <AddFilesButton id={addId} pending={pending} disabled={disabled} />
        </div>
      ) : null}
      <p className='sr-only' aria-live='polite'>
        {pending.announcement}
      </p>
    </div>
  );
}

/** Attach files: the native picker, several files at once (design I-1). */
export function AddFilesButton({
  id,
  pending,
  disabled = false,
  size,
  className,
}: {
  readonly id?: string;
  readonly pending: PendingFiles;
  readonly disabled?: boolean;
  readonly size?: 'sm' | 'default';
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        id={id}
        type='button'
        variant='outline'
        size={size}
        className={cn(className)}
        disabled={disabled || pending.locked}
        focusableWhenDisabled
        onClick={() => inputRef.current?.click()}
      >
        <PaperclipIcon data-icon='inline-start' />
        {t('attachments.add')}
      </Button>
      <input
        ref={inputRef}
        type='file'
        multiple
        hidden
        tabIndex={-1}
        data-testid='attach-files-input'
        onChange={(event) => {
          pending.add([...(event.target.files ?? [])]);
          event.target.value = '';
        }}
      />
    </>
  );
}

/** The dashed outline and words a surface shows while files are dragged over it (design I-2). */
export function DropHint({
  dragging,
}: {
  readonly dragging: boolean;
}): ReactElement | null {
  const { t } = useTranslation();
  if (!dragging) return null;
  return (
    <p className='text-sm font-medium text-primary'>{t('attachments.drop')}</p>
  );
}
