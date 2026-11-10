import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';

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
}: {
  readonly task: TaskDetail;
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

  return (
    <section
      aria-label={copy.name}
      className='flex flex-col gap-3 rounded-lg border bg-card p-4'
    >
      <h2 className='text-sm font-semibold'>{copy.name}</h2>
      {external ? (
        <>
          <a
            href={external.url}
            target='_blank'
            rel='noreferrer noopener'
            className='flex min-w-0 items-center gap-2 text-sm font-medium underline-offset-4 hover:underline'
          >
            <PlatformMark platform={platform} className='size-4 shrink-0' />
            <span className='truncate'>{external.key}</span>
          </a>
          {external.syncStatus === 'failed' ? (
            <p role='status' className='text-sm text-destructive'>
              {copy.failed}
            </p>
          ) : (
            <p className='text-xs text-muted-foreground'>
              {external.syncedAt
                ? t('tasks.external.syncedAt', {
                    time: format.dateTime(external.syncedAt),
                  })
                : null}
            </p>
          )}
          <p className='text-xs text-muted-foreground'>{copy.followsHint}</p>
          {error ? <p className='text-sm text-destructive'>{error}</p> : null}
          {task.can.handle ? (
            <div>
              <Button
                type='button'
                variant='outline'
                size='sm'
                disabled={busy}
                onClick={() => void run('DELETE', 'externalLink')}
              >
                {busy ? <Spinner data-icon='inline-start' /> : null}
                {t('tasks.external.unlink')}
              </Button>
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
