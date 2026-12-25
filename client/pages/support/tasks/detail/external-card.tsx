import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { CircleAlertIcon, ExternalLinkIcon, UnlinkIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';
import { cn } from 'cn';

import { linkHref } from '#lib/link-href';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';

import { reasonOf, statusOf } from '../../errors.js';
import { useTicketFormat } from '../../tickets/format.js';
import type { TaskDetail } from '../types.js';
import { usePlatformCopy } from '../platform-copy.js';
import { PlatformMark } from '../task-source.js';

/** What a refusal means to the person, from the reason the server gives. */
function refusalKey(error: unknown): string {
  const reason = reasonOf(error);
  switch (reason) {
    case 'GITHUB_NOT_FOUND':
    case 'GITHUB_UNREACHABLE':
    case 'GITHUB_REFUSED':
    case 'GITHUB_NOT_CONNECTED':
    case 'EXTERNAL_ALREADY_LINKED':
    case 'INVALID_INPUT':
      return `tasks.external.errors.${reason}`;
    default:
      return statusOf(error) === 403
        ? 'support.saveError.forbidden'
        : 'tasks.external.errors.failed';
  }
}

/**
 * Where a task on another platform lives: its issue, when it was last read, and the way to stop following it. A task
 * of ours shows nothing: it follows an issue only from its creation (Add task → From an integration), never by turning
 * into one later, which would replace its own words, status and page.
 */
export function TaskExternalCard({
  task,
  onChanged,
  inDialog = false,
  framed = true,
}: {
  readonly task: TaskDetail;
  /** Without its frame, as a section of the page's side column (`ASIDE`). */
  readonly framed?: boolean;
  /** In the dialog a task on another platform opens in: its first section, without a frame or a heading. */
  readonly inDialog?: boolean;
  /** The task changed: read it and its history again. */
  readonly onChanged: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const { external } = task;
  const platform = external?.platform ?? 'github';
  const copy = usePlatformCopy(platform);
  if (!external) return null;

  const synced =
    external?.syncedAt && external.syncStatus !== 'failed'
      ? t('tasks.external.syncedAt', {
          time: format.dateTime(external.syncedAt),
        })
      : null;

  return (
    <section
      aria-label={copy.name}
      // Parted from the unframed card above it by the side column's rule (styles.css).
      data-framed={framed && !inDialog ? undefined : 'false'}
      className={cn(
        'flex flex-col gap-3',
        !inDialog && framed && 'rounded-lg border bg-card p-4',
      )}
    >
      <h2
        className={cn(
          'text-sm font-semibold',
          inDialog && 'sr-only',
          // Unframed, the title reads as an unframed PropertyCard's does: muted.
          !framed && 'text-muted-foreground',
        )}
      >
        {copy.name}
      </h2>
      {/* The issue, and at the row's end when it was last read; that the platform decides is under the pointer. */}
      <div className='flex min-w-0 items-center gap-3'>
        <a
          href={linkHref(external.url)}
          target='_blank'
          rel='noreferrer noopener'
          className='group flex min-w-0 items-center gap-2 text-sm font-medium hover:text-primary'
        >
          <PlatformMark platform={platform} className='size-4 shrink-0' />
          <span className='truncate'>{external.key}</span>
          <ExternalLinkIcon className='size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground' />
        </a>
        {/* Who it is assigned to there, on the issue's own line. */}
        {external.assignee ? (
          <span className='min-w-0 truncate text-sm text-muted-foreground'>
            {t('tasks.external.assignedTo', { name: external.assignee })}
          </span>
        ) : null}
        {synced ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <span className='ml-auto shrink-0 text-xs text-muted-foreground' />
              }
            >
              {synced}
            </TooltipTrigger>
            <TooltipContent>{copy.followsHint}</TooltipContent>
          </Tooltip>
        ) : null}
      </div>
      {external.syncStatus === 'failed' ? (
        // A note under the issue's row rather than an Alert, whose app-wide padding (styles.css) is a page's, not a row's.
        <p
          role='status'
          className='flex items-start gap-1.5 rounded-md bg-destructive/5 px-2.5 py-1.5 text-xs leading-5 text-destructive'
        >
          <CircleAlertIcon
            aria-hidden='true'
            className='mt-0.75 size-3.5 shrink-0'
          />
          {copy.failed}
        </p>
      ) : null}
      {/* On a page (not in the dialog, whose footer has it) the way to stop following it closes the section. */}
      {!inDialog && task.can.handle ? (
        <div>
          <UnlinkTaskButton task={task} onChanged={onChanged} />
        </div>
      ) : null}
    </section>
  );
}

/**
 * Stops a task following its issue, after a confirmation that says what follows: the task is ours again as it now
 * reads, and the issue on the platform is left as it is.
 */
export function UnlinkTaskButton({
  task,
  onChanged,
  variant = 'ghost',
  size = 'sm',
  className,
}: {
  readonly task: TaskDetail;
  readonly onChanged: () => void;
  readonly variant?: 'ghost' | 'outline';
  readonly size?: 'xs' | 'sm' | 'default';
  readonly className?: string;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const copy = usePlatformCopy(task.external?.platform);
  if (!task.external) return null;
  const key = task.external.key;

  async function unlink(): Promise<void> {
    setBusy(true);
    setError(undefined);
    try {
      await api.request({
        path: `tasks/${encodeURIComponent(task.id)}/externalLink`,
        method: 'DELETE',
      });
      setOpen(false);
      onChanged();
    } catch (failure: unknown) {
      setError(t(refusalKey(failure)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        type='button'
        variant={variant}
        size={size}
        className={className}
        onClick={() => {
          setError(undefined);
          setOpen(true);
        }}
      >
        <UnlinkIcon data-icon='inline-start' />
        {t('tasks.external.unlink')}
      </Button>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (!busy) setOpen(next);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('tasks.external.unlinkConfirm.title', { key })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('tasks.external.unlinkConfirm.description', {
                key,
                platform: copy.name,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error ? (
            <p role='alert' className='text-sm text-destructive'>
              {error}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t('tasks.external.unlinkConfirm.keep')}
            </AlertDialogCancel>
            <Button disabled={busy} onClick={() => void unlink()}>
              {busy ? <Spinner data-icon='inline-start' /> : null}
              {t('tasks.external.unlink')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
