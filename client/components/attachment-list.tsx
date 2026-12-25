/**
 * Files on a record or a message, presented: safe images as thumbnails and everything else as a chip with its name,
 * size and a download (`AttachmentList`); the files waiting to go with a message (`PendingAttachments`); and a section
 * of a record's files that takes uploads by picking, pasting or dropping (`AttachmentPanel`). Purely presentational:
 * the consumer gives the files and hears about previews, uploads and removals. Without `onPreview`, images open in
 * the item's own dialog and other files download. Every word comes from `labels`, English by default; `{name}`-style
 * placeholders are filled in here.
 *
 * Application changes (recorded in `.agents/rules/components.md`, attachments design §4): (a) a pending file can be
 * failed, with its reason in words, a retry when the failure is retryable and its removal; an uploading one keeps its
 * removal (cancel); (b) an image thumbnail that fails to load falls back to the file chip; (c) `PendingAttachments`
 * takes `disabled`; (d) `AttachmentPanel` names the file in its removal title and shows a removal error inside its
 * confirmation; (e) `AttachmentPanel` takes a `pending` slot under its header; (f) the icon buttons have tooltips;
 * (g) a download returning a promise shows a spinner on its button while it runs, and the removal confirmation shows
 * its `removing` label with a spinner; remove buttons carry `data-remove-id`.
 */
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  FileIcon,
  Loader2Icon,
  PaperclipIcon,
  RotateCwIcon,
  TriangleAlertIcon,
  UploadIcon,
  XIcon,
} from 'lucide-react';
import {
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type ReactElement,
  type ReactNode,
} from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Button } from '#components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '#components/ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { cn } from 'cn';
import { Hint } from '#components/hint';

export interface AttachmentFile {
  readonly id: string;
  readonly name: string;
  /** In bytes, when the source provides it. */
  readonly size?: number;
  /** Shown inline for an image. */
  readonly url: string;
  readonly downloadUrl: string;
  /** A safe image the browser may show. */
  readonly image: boolean;
  /** The reader may remove it. */
  readonly canRemove?: boolean;
}

export interface AttachmentLabels {
  readonly title: string;
  readonly images: string;
  readonly files: string;
  readonly pending: string;
  readonly upload: string;
  /** `{name}` is the file. */
  readonly preview: string;
  readonly download: string;
  readonly remove: string;
  readonly uploading: string;
  readonly removeTitle: string;
  readonly removeDescription: string;
  readonly removeConfirm: string;
  readonly cancel: string;
  readonly previous: string;
  readonly next: string;
  /** `{name}` is the file (change a). */
  readonly retry?: string;
  /** The removal confirmation's button while it runs (change g). */
  readonly removing?: string;
  /** A removal that failed without the consumer saying why. */
  readonly removeFailed?: string;
}

const defaultLabels: AttachmentLabels = {
  title: 'Attachments',
  images: 'Images',
  files: 'Files',
  pending: 'Files to send',
  upload: 'Upload',
  preview: 'Preview {name}',
  download: 'Download {name}',
  remove: 'Remove {name}',
  uploading: 'Uploading {name}…',
  removeTitle: 'Remove this file?',
  removeDescription: '“{name}” is deleted for everyone.',
  removeConfirm: 'Remove',
  cancel: 'Cancel',
  previous: 'Previous file',
  next: 'Next file',
  retry: 'Upload {name} again',
  removing: 'Removing…',
  removeFailed: 'It was not removed. Try again.',
};

/** An icon button with its name as a tooltip too (change f). */
function TipButton({
  label,
  children,
  ...props
}: React.ComponentProps<typeof Button> & {
  readonly label: string;
}): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button aria-label={label} {...props} />}>
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function fill(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(/\{(\w+)\}/gu, (whole, key: string) =>
    key in values ? (values[key] ?? whole) : whole,
  );
}

function bytes(size: number | undefined, locale: string | undefined): string {
  if (size === undefined) return '';
  const units = ['B', 'KB', 'MB', 'GB'] as const;
  let value = size;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const number = new Intl.NumberFormat(locale, {
    maximumFractionDigits: unit === 0 ? 0 : 1,
  }).format(value);
  return `${number} ${units[unit] ?? 'B'}`;
}

export interface AttachmentListProps {
  /** Override downloads, for example to validate URLs or authenticate a request; a promise shows a spinner (change g). */
  readonly onDownload?: (file: AttachmentFile) => void | Promise<void>;
  readonly files: readonly AttachmentFile[];
  /** Previews a file the consumer's way, stepping through `files` from `index`; every file opens it. */
  readonly onPreview?: (
    files: readonly AttachmentFile[],
    index: number,
  ) => void;
  /** Asks to remove a file the reader may remove; the consumer confirms it. */
  readonly onRemove?: (file: AttachmentFile) => void;
  readonly removingId?: string | null;
  readonly locale?: string;
  readonly labels?: AttachmentLabels;
  readonly className?: string;
}

export function AttachmentList({
  files,
  onDownload,
  onPreview,
  onRemove,
  removingId = null,
  locale,
  labels = defaultLabels,
  className,
}: AttachmentListProps): ReactElement | null {
  const [shown, setShown] = useState<number | null>(null);
  const [downloading, setDownloading] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const download = (file: AttachmentFile): void => {
    if (!onDownload || downloading.has(file.id)) return;
    const running = onDownload(file);
    if (!running) return;
    setDownloading((current) => new Set(current).add(file.id));
    void running.finally(() =>
      setDownloading((current) => {
        const next = new Set(current);
        next.delete(file.id);
        return next;
      }),
    );
  };
  // Change b: an image that fails to load is listed as a file instead of a broken picture.
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());
  const images = files.filter((file) => file.image && !broken.has(file.id));
  const others = files.filter((file) => !file.image || broken.has(file.id));
  // The consumer's preview steps through every file; the item's own only through the images.
  const previewed = onPreview ? [...images, ...others] : images;
  if (files.length === 0) return null;
  const open = (file: AttachmentFile): void => {
    const index = previewed.indexOf(file);
    if (onPreview) onPreview(previewed, index);
    else setShown(index);
  };

  const removeButton = (file: AttachmentFile, overlay: boolean): ReactNode =>
    onRemove && file.canRemove ? (
      <TipButton
        variant={overlay ? 'secondary' : 'ghost'}
        size='icon-xs'
        className={cn(
          overlay &&
            'absolute top-1 right-1 opacity-90 shadow-sm sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100',
        )}
        label={fill(labels.remove, { name: file.name })}
        disabled={removingId === file.id}
        data-remove-id={file.id}
        onClick={() => onRemove(file)}
      >
        {removingId === file.id ? (
          <Loader2Icon className='animate-spin' />
        ) : (
          <XIcon />
        )}
      </TipButton>
    ) : null;

  return (
    <div
      className={cn('flex min-w-0 flex-col gap-2', className)}
      data-slot='attachment-list'
    >
      {images.length > 0 ? (
        <ul className='flex flex-wrap gap-2' aria-label={labels.images}>
          {images.map((file) => (
            <li key={file.id} className='group relative'>
              {/* ui-component-exception: the whole thumbnail is the preview target; Button's height, padding, centering, border, hover and press offset would all have to be overridden */}
              <button
                type='button'
                className='block size-20 overflow-hidden rounded-md border bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:size-24'
                aria-label={fill(labels.preview, { name: file.name })}
                title={
                  file.size === undefined
                    ? file.name
                    : `${file.name} · ${bytes(file.size, locale)}`
                }
                onClick={() => open(file)}
              >
                <img
                  src={file.url}
                  alt={file.name}
                  loading='lazy'
                  className='size-full object-cover'
                  onError={() =>
                    setBroken((current) => new Set(current).add(file.id))
                  }
                />
              </button>
              {removeButton(file, true)}
            </li>
          ))}
        </ul>
      ) : null}
      {others.length > 0 ? (
        <ul className='flex min-w-0 flex-wrap gap-2' aria-label={labels.files}>
          {others.map((file) => (
            <li
              key={file.id}
              className='flex max-w-full min-w-0 items-center gap-1 rounded-md border bg-background py-1 pr-1 pl-2 text-sm'
            >
              <FileIcon
                className='size-3.5 shrink-0 text-muted-foreground'
                aria-hidden='true'
              />
              {onPreview ? (
                <button
                  type='button'
                  className='min-w-0 truncate text-left focus-visible:text-primary focus-visible:outline-none hover:text-primary'
                  aria-label={fill(labels.preview, { name: file.name })}
                  onClick={() => open(file)}
                >
                  {file.name}
                </button>
              ) : (
                <a
                  href={file.downloadUrl}
                  download={file.name}
                  className='min-w-0 truncate hover:text-primary'
                >
                  {file.name}
                </a>
              )}
              <span className='shrink-0 text-xs text-muted-foreground tabular-nums'>
                {bytes(file.size, locale)}
              </span>
              <TipButton
                variant='ghost'
                size='icon-xs'
                className='shrink-0 text-muted-foreground'
                label={fill(labels.download, { name: file.name })}
                render={
                  onDownload ? undefined : (
                    <a href={file.downloadUrl} download={file.name} />
                  )
                }
                nativeButton={Boolean(onDownload)}
                aria-busy={downloading.has(file.id) || undefined}
                onClick={onDownload ? () => download(file) : undefined}
              >
                {downloading.has(file.id) ? (
                  <Loader2Icon className='animate-spin' />
                ) : (
                  <DownloadIcon />
                )}
              </TipButton>
              {removeButton(file, false)}
            </li>
          ))}
        </ul>
      ) : null}
      {shown !== null && shown >= 0 ? (
        <ImagePreview
          files={previewed}
          index={shown}
          labels={labels}
          onClose={() => setShown(null)}
        />
      ) : null}
    </div>
  );
}

/** The item's own preview: images one at a time, with stepping and a download. */
function ImagePreview({
  files,
  index: initial,
  labels,
  onClose,
}: {
  readonly files: readonly AttachmentFile[];
  readonly index: number;
  readonly labels: AttachmentLabels;
  readonly onClose: () => void;
}): ReactElement | null {
  const [index, setIndex] = useState(initial);
  const file = files[index];
  if (!file) return null;
  const step = (by: number): void =>
    setIndex((value) => (value + by + files.length) % files.length);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className='flex max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] flex-col gap-3 sm:max-w-4xl'>
        <div className='flex min-w-0 items-center gap-2 pr-8'>
          <DialogTitle className='min-w-0 flex-1 truncate'>
            {file.name}
          </DialogTitle>
          {files.length > 1 ? (
            <>
              <Button
                variant='ghost'
                size='icon-sm'
                aria-label={labels.previous}
                onClick={() => step(-1)}
              >
                <ChevronLeftIcon />
              </Button>
              <Button
                variant='ghost'
                size='icon-sm'
                aria-label={labels.next}
                onClick={() => step(1)}
              >
                <ChevronRightIcon />
              </Button>
            </>
          ) : null}
          <Button
            variant='ghost'
            size='icon-sm'
            aria-label={fill(labels.download, { name: file.name })}
            render={<a href={file.downloadUrl} download={file.name} />}
            nativeButton={false}
          >
            <DownloadIcon />
          </Button>
        </div>
        <div className='flex min-h-0 flex-1 items-center justify-center overflow-auto'>
          <img
            src={file.url}
            alt={file.name}
            className='max-h-[75dvh] max-w-full object-contain'
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A file being added: its name while it uploads, then a chip that can be taken back. */
export interface PendingAttachment {
  readonly key: string;
  readonly name: string;
  readonly size: number;
  /** Uploaded: its thumbnail when it is an image. */
  readonly done: boolean;
  readonly thumbnailUrl?: string | null;
  /** Change a: why it failed, in words; the chip then shows a warning instead of a spinner. */
  readonly failed?: string | null;
  /** Change a: a failure worth trying again (a network error), not one bound to fail again (too large). */
  readonly retryable?: boolean;
}

/** The files added to a message before it is sent. */
export function PendingAttachments({
  files,
  onRemove,
  onRetry,
  disabled = false,
  locale,
  labels = defaultLabels,
}: {
  readonly files: readonly PendingAttachment[];
  readonly onRemove: (key: string) => void;
  /** Change a: tries a retryable failure again. */
  readonly onRetry?: (key: string) => void;
  /** Change c: nothing can be removed or retried, such as while a send's outcome is unknown. */
  readonly disabled?: boolean;
  readonly locale?: string;
  readonly labels?: AttachmentLabels;
}): ReactElement | null {
  if (files.length === 0) return null;
  return (
    <ul
      className='flex min-w-0 flex-wrap gap-2'
      aria-label={labels.pending}
      data-testid='pending-attachments'
    >
      {files.map((file) => (
        <li
          key={file.key}
          data-failed={file.failed ? true : undefined}
          className='flex max-w-full min-w-0 items-center gap-1.5 rounded-md border bg-background py-1 pr-1 pl-2 text-sm data-failed:border-destructive/50'
        >
          {file.failed ? (
            <TriangleAlertIcon
              className='size-3.5 shrink-0 text-destructive'
              aria-hidden='true'
            />
          ) : file.done && file.thumbnailUrl ? (
            <img
              src={file.thumbnailUrl}
              alt=''
              className='size-5 shrink-0 rounded-sm object-cover'
            />
          ) : file.done ? (
            <FileIcon
              className='size-3.5 shrink-0 text-muted-foreground'
              aria-hidden='true'
            />
          ) : (
            <Loader2Icon
              className='size-3.5 shrink-0 animate-spin'
              aria-label={fill(labels.uploading, { name: file.name })}
            />
          )}
          <Hint text={file.name} render={<span className='min-w-0 truncate' />}>
            {file.name}
          </Hint>
          {file.failed ? (
            <span className='shrink-0 text-xs text-destructive'>
              {file.failed}
            </span>
          ) : (
            <span className='shrink-0 text-xs text-muted-foreground tabular-nums'>
              {bytes(file.size, locale)}
            </span>
          )}
          {file.failed && file.retryable && onRetry ? (
            <TipButton
              variant='ghost'
              size='icon-xs'
              label={fill(labels.retry ?? defaultLabels.retry ?? '', {
                name: file.name,
              })}
              disabled={disabled}
              onClick={() => onRetry(file.key)}
            >
              <RotateCwIcon />
            </TipButton>
          ) : null}
          <TipButton
            variant='ghost'
            size='icon-xs'
            label={fill(labels.remove, { name: file.name })}
            disabled={disabled}
            data-remove-key={file.key}
            onClick={() => onRemove(file.key)}
          >
            <XIcon />
          </TipButton>
        </li>
      ))}
    </ul>
  );
}

export interface AttachmentPanelProps extends Omit<
  AttachmentListProps,
  'onRemove' | 'className'
> {
  /** Takes picked, pasted or dropped files; without it, the panel only lists. Nothing renders without files then. */
  readonly onUpload?: (files: readonly File[]) => void;
  /** The names of the files uploading now. */
  readonly uploading?: readonly string[];
  /** Under the title, such as the size limit. */
  readonly hint?: string;
  /**
   * Removes a file after the item confirmed it. Resolving with `{ error }` keeps the confirmation open with that error
   * shown in it (change d); resolving otherwise closes it.
   */
  readonly onRemove?: (
    file: AttachmentFile,
  ) => Promise<void | { readonly error: ReactNode }>;
  /** Change e: files on their way in (uploading, failed), under the header. */
  readonly pending?: ReactNode;
  readonly className?: string;
}

/**
 * A record's own files as a section: "Upload", or paste and drop while it has focus; removing asks first. Without
 * files it is one compact row.
 */
export function AttachmentPanel({
  files,
  onUpload,
  uploading = [],
  hint,
  onRemove,
  pending,
  labels = defaultLabels,
  className,
  ...list
}: AttachmentPanelProps): ReactElement | null {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [removing, setRemoving] = useState<AttachmentFile | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<ReactNode>(null);
  if (files.length === 0 && !onUpload) return null;
  const empty = files.length === 0;
  const status =
    uploading.length > 0
      ? fill(labels.uploading, { name: uploading[0] ?? '' })
      : hint;

  const dropHandlers = onUpload
    ? {
        onDragOver: (event: DragEvent) => {
          if (!event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          setDragging(true);
        },
        onDragLeave: () => setDragging(false),
        onDrop: (event: DragEvent) => {
          setDragging(false);
          if (event.dataTransfer.files.length === 0) return;
          event.preventDefault();
          onUpload([...event.dataTransfer.files]);
        },
        onPaste: (event: ClipboardEvent) => {
          const pasted = [...event.clipboardData.files];
          if (pasted.length === 0) return;
          event.preventDefault();
          onUpload(pasted);
        },
      }
    : {};

  const uploadButton = onUpload ? (
    <>
      <Button
        variant='ghost'
        size='sm'
        disabled={uploading.length > 0}
        onClick={() => inputRef.current?.click()}
      >
        {uploading.length > 0 ? (
          <Loader2Icon data-icon='inline-start' className='animate-spin' />
        ) : (
          <UploadIcon data-icon='inline-start' />
        )}
        {labels.upload}
      </Button>
      <input
        ref={inputRef}
        type='file'
        multiple
        hidden
        data-testid='attachment-file-input'
        onChange={(event) => {
          onUpload([...(event.target.files ?? [])]);
          event.target.value = '';
        }}
      />
    </>
  ) : null;

  return (
    <section
      aria-label={labels.title}
      tabIndex={onUpload ? 0 : undefined}
      className={cn(
        'rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring',
        empty
          ? 'flex flex-wrap items-center justify-between gap-2 border border-dashed px-4 py-2'
          : 'space-y-3 border bg-card p-4 text-card-foreground',
        dragging && 'border-primary bg-primary/5',
        className,
      )}
      data-slot='attachment-panel'
      {...dropHandlers}
    >
      {empty ? (
        <>
          <div className='flex min-w-0 items-center gap-2 text-sm text-muted-foreground'>
            <PaperclipIcon className='size-4 shrink-0' aria-hidden='true' />
            <h2 className='font-medium'>{labels.title}</h2>
            {status ? (
              <span className='hidden truncate sm:inline'>{status}</span>
            ) : null}
          </div>
          {uploadButton}
          {pending ? <div className='basis-full'>{pending}</div> : null}
        </>
      ) : (
        <>
          <div className='flex items-start justify-between gap-2'>
            <div className='min-w-0'>
              <h2 className='flex items-center gap-2 text-sm font-semibold'>
                {labels.title}
                <span className='text-xs font-normal text-muted-foreground tabular-nums'>
                  {files.length}
                </span>
              </h2>
              {status ? (
                <p className='text-xs text-muted-foreground'>{status}</p>
              ) : null}
            </div>
            {uploadButton}
          </div>
          {pending}
          <AttachmentList
            files={files}
            labels={labels}
            removingId={busyId}
            {...list}
            {...(onRemove
              ? {
                  onRemove: (file: AttachmentFile) => {
                    setRemoveError(null);
                    setRemoving(file);
                  },
                }
              : {})}
          />
        </>
      )}
      <AlertDialog
        open={removing !== null}
        onOpenChange={(open) => {
          // Not while it is being removed: a failure would have nowhere to show.
          if (!open && busyId === null) setRemoving(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {fill(labels.removeTitle, { name: removing?.name ?? '' })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {fill(labels.removeDescription, { name: removing?.name ?? '' })}
            </AlertDialogDescription>
            {removeError}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busyId !== null}>
              {labels.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              variant='destructive'
              disabled={busyId !== null}
              onClick={() => {
                if (!removing || !onRemove) return;
                setBusyId(removing.id);
                setRemoveError(null);
                void onRemove(removing)
                  .then((result) => {
                    // Change d: a failure the consumer words stays in the confirmation (I3).
                    if (result && 'error' in result)
                      setRemoveError(result.error);
                    else setRemoving(null);
                  })
                  .catch(() =>
                    setRemoveError(
                      <p role='alert' className='text-sm text-destructive'>
                        {labels.removeFailed ?? defaultLabels.removeFailed}
                      </p>,
                    ),
                  )
                  .finally(() => setBusyId(null));
              }}
            >
              {busyId !== null ? (
                <Loader2Icon
                  data-icon='inline-start'
                  className='animate-spin'
                />
              ) : null}
              {busyId !== null
                ? (labels.removing ?? defaultLabels.removing)
                : labels.removeConfirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
