import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useState } from 'react';

import { linkHref } from '#lib/link-href';
import { LongText } from '#components/long-text';
import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';

import { InitialAvatar } from '../../initial-avatar.js';
import { RelativeTime } from '../../relative-time.js';
import { useTicketFormat } from '../../tickets/format.js';
import { usePlatformCopy } from '../platform-copy.js';
import type { TaskDetail } from '../types.js';
import { PlatformMarkdown } from './platform-markdown.js';

/** How many comments show before the rest are folded under a button. */
const FIRST_SHOWN = 3;

/** A comment on the issue, as the server last read it (`GET tasks/:id/externalComments`). */
interface ExternalComment {
  readonly id: string;
  readonly author: string | null;
  readonly body: string;
  readonly url: string | null;
  readonly createdAt: string;
}

/**
 * The comments on the issue a task follows, oldest first, as the issue's last read found them: read only, for the
 * discussion stays on the platform. Read again whenever the issue was (its `syncedAt` moves), so what opening the task
 * brought shows. Nothing for a task of ours.
 */
export function TaskExternalComments({
  task,
}: {
  readonly task: TaskDetail;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const format = useTicketFormat();
  const copy = usePlatformCopy(task.external?.platform);
  const [comments, setComments] = useState<readonly ExternalComment[]>();
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  const follows = Boolean(task.external);
  const readAt = task.external?.syncedAt ?? null;
  useEffect(() => {
    if (!follows) return;
    let current = true;
    api
      .request<{ data: ExternalComment[] }>({
        path: `tasks/${encodeURIComponent(task.id)}/externalComments`,
      })
      .then(
        ({ data }) => {
          if (!current) return;
          setComments(data);
          setFailed(false);
        },
        () => {
          if (current) setFailed(true);
        },
      );
    return () => {
      current = false;
    };
  }, [api, task.id, follows, readAt]);
  if (!follows) return null;

  const title = t('tasks.external.comments.title', { platform: copy.name });
  return (
    <section aria-label={title} className='flex flex-col gap-3'>
      <h3 className='text-sm font-medium text-muted-foreground'>
        {comments?.length
          ? t('tasks.external.comments.titleCount', {
              platform: copy.name,
              count: comments.length,
            })
          : title}
      </h3>
      {comments === undefined ? (
        failed ? (
          <p className='text-sm text-muted-foreground'>
            {t('tasks.external.comments.loadFailed')}
          </p>
        ) : (
          <div className='flex flex-col gap-2'>
            <Skeleton className='h-4 w-1/3' />
            <Skeleton className='h-12 w-full' />
          </div>
        )
      ) : comments.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('tasks.external.comments.empty')}
        </p>
      ) : (
        <ol className='flex flex-col gap-4'>
          {(all ? comments : comments.slice(0, FIRST_SHOWN)).map((comment) => {
            const name = comment.author ?? t('tasks.external.comments.someone');
            return (
              <li key={comment.id} className='flex min-w-0 gap-2.5'>
                <InitialAvatar name={name} id={`issue:${name}`} size='sm' />
                <article
                  aria-label={name}
                  className='flex min-w-0 flex-1 flex-col gap-1'
                >
                  <header className='flex min-w-0 flex-wrap items-center gap-x-2 text-sm'>
                    <span className='font-medium'>{name}</span>
                    <RelativeTime
                      at={comment.createdAt}
                      full={format.fullDateTime(comment.createdAt)}
                      href={linkHref(comment.url ?? '')}
                      className='text-xs text-muted-foreground'
                    />
                  </header>
                  <LongText lines={6}>
                    <PlatformMarkdown>{comment.body}</PlatformMarkdown>
                  </LongText>
                </article>
              </li>
            );
          })}
        </ol>
      )}
      {comments && comments.length > FIRST_SHOWN ? (
        <div>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='h-auto px-0 text-muted-foreground hover:bg-transparent hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:text-foreground dark:hover:bg-transparent'
            aria-expanded={all}
            onClick={() => setAll((open) => !open)}
          >
            {all
              ? t('tasks.external.comments.fewer')
              : t('tasks.external.comments.more', {
                  count: comments.length - FIRST_SHOWN,
                })}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
