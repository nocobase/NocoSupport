import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { CircleAlertIcon, ExternalLinkIcon, UnlinkIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';
import { cn } from 'cn';

import { Alert, AlertDescription } from '#components/ui/alert';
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
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { reasonOf, statusOf } from '../../errors.js';
import { useTicketFormat } from '../../tickets/format.js';
import type { TaskDetail } from '../types.js';
import { usePlatformCopy } from '../platform-copy.js';
import { PlatformMark } from '../task-source.js';

type Mode = 'link' | 'create';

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
 * Where the task lives when it is an issue on GitHub, and the way there when it is ours and GitHub is connected. Shows
 * nothing otherwise, as a deployment without GitHub has no use for it.
 */
export function TaskExternalCard({
  task,
  onChanged,
  inDialog = false,
}: {
  readonly task: TaskDetail;
  /** In the dialog a task on another platform opens in: its first section, without a frame or a heading. */
  readonly inDialog?: boolean;
  /** The task changed: read it and its history again. */
  readonly onChanged: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const format = useTicketFormat();
  const [mode, setMode] = useState<Mode | null>(null);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const { external, linkable } = task;
  // The platform its issue is on, or the one it can follow one on.
  const platform = external?.platform ?? linkable?.platform ?? 'github';
  const copy = usePlatformCopy(platform, linkable?.defaultRepo);
  if (!external && !linkable) return null;

  function start(next: Mode): void {
    setMode(next);
    setError(undefined);
    setValue(next === 'create' ? (linkable?.defaultRepo ?? '') : '');
  }

  async function run(
    method: 'POST' | 'DELETE',
    path: string,
    json?: Record<string, string>,
  ): Promise<void> {
    setBusy(true);
    setError(undefined);
    try {
      await api.request({
        path: `tasks/${encodeURIComponent(task.id)}/${path}`,
        method,
        ...(json ? { json } : {}),
      });
      setMode(null);
      setValue('');
      onChanged();
    } catch (failure: unknown) {
      setError(t(refusalKey(failure)));
    } finally {
      setBusy(false);
    }
  }

  const submit = (): void => {
    if (!value.trim()) return;
    void (mode === 'create'
      ? run('POST', 'externalIssue', { repo: value.trim(), platform })
      : run('POST', 'externalLink', { url: value.trim(), platform }));
  };

  const synced =
    external?.syncedAt && external.syncStatus !== 'failed'
      ? t('tasks.external.syncedAt', {
          time: format.dateTime(external.syncedAt),
        })
      : null;

  return (
    <section
      aria-label={copy.name}
      className={cn(
        'flex flex-col gap-3',
        !inDialog && 'rounded-lg border bg-card p-4',
      )}
    >
      <h2 className={cn('text-sm font-semibold', inDialog && 'sr-only')}>
        {copy.name}
      </h2>
      {external ? (
        <>
          {/* The issue, and at the row's end when it was last read; that the platform decides is under the pointer. */}
          <div className='flex min-w-0 items-center gap-3'>
            <a
              href={external.url}
              target='_blank'
              rel='noreferrer noopener'
              className='group flex min-w-0 items-center gap-2 text-sm font-medium underline-offset-4 hover:underline'
            >
              <PlatformMark platform={platform} className='size-4 shrink-0' />
              <span className='truncate'>{external.key}</span>
              <ExternalLinkIcon className='size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground' />
            </a>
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
            <Alert variant='destructive' role='status'>
              <CircleAlertIcon />
              <AlertDescription className='flex flex-col items-start gap-2'>
                <p>{copy.failed}</p>
                {/* Where stopping to follow it is most wanted: the issue cannot be read. Under the words, not beside
                    them, so the message keeps the alert's width. */}
                {task.can.handle ? (
                  <UnlinkTaskButton
                    task={task}
                    onChanged={onChanged}
                    variant='outline'
                    size='xs'
                    className='text-foreground'
                  />
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}
          {/* On a page (not in the dialog, whose footer has it) the way to stop following it closes the section. */}
          {!inDialog && task.can.handle && external.syncStatus !== 'failed' ? (
            <div>
              <UnlinkTaskButton task={task} onChanged={onChanged} />
            </div>
          ) : null}
        </>
      ) : mode ? (
        <form
          noValidate
          className='flex flex-col gap-2'
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <Input
            autoFocus
            value={value}
            maxLength={1024}
            aria-label={mode === 'create' ? copy.createLabel : copy.linkLabel}
            placeholder={
              mode === 'create' ? copy.createPlaceholder : copy.linkPlaceholder
            }
            aria-invalid={error ? true : undefined}
            onChange={(event) => setValue(event.target.value)}
          />
          <p className='text-xs text-muted-foreground'>
            {mode === 'create' ? copy.createHint : copy.linkHint}
          </p>
          {error ? <p className='text-sm text-destructive'>{error}</p> : null}
          <div className='flex gap-2'>
            <Button type='submit' size='sm' disabled={busy || !value.trim()}>
              {busy ? <Spinner data-icon='inline-start' /> : null}
              {t(`tasks.external.${mode}Submit`)}
            </Button>
            <Button
              type='button'
              variant='ghost'
              size='sm'
              disabled={busy}
              onClick={() => setMode(null)}
            >
              {t('actions.cancel')}
            </Button>
          </div>
        </form>
      ) : (
        <div className='flex flex-wrap gap-2'>
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() => start('link')}
          >
            <PlatformMark platform={platform} className='size-4' />
            {copy.followItem}
          </Button>
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() => start('create')}
          >
            {copy.openItem}
          </Button>
        </div>
      )}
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
