import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useRef } from 'react';

import { LongText } from '#components/long-text';
import { Skeleton } from '#components/ui/skeleton';

import { TitleChange } from '../../title-change.js';
import { EntryFiles } from '../../attachments/entry-files.js';
import { EntryMarkdown } from '../../attachments/entry-markdown.js';
import {
  filesOutsideText,
  hasInlineFiles,
} from '../../attachments/inline-files.js';
import type { AttachedFile } from '../../attachments/types.js';
import { InitialAvatar } from '../../initial-avatar.js';

import { RelativeTime } from '../../relative-time.js';
import { LoadError } from '../../load-error.js';
import { useTicketFormat } from '../../tickets/format.js';
import { OlderEntriesButton } from '../../tickets/detail/timeline.js';
import { useOlderEntries } from '../../tickets/detail/older-entries.js';
import {
  taskActivitySentence,
  type TaskTimelineState,
} from './timeline-data.js';

/** The task's history: notes as cards, activity as one muted line each, oldest first (design §3.4). */
export function TaskTimeline({
  timeline,
}: {
  readonly timeline: TaskTimelineState;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const { entries, refs } = timeline;
  const firstRef = useRef<HTMLLIElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const loadOlder = useOlderEntries(timeline, listRef, firstRef);

  if (timeline.error)
    return <LoadError error={timeline.error} onRetry={timeline.retry} />;
  if (!entries)
    return (
      <div
        role='status'
        aria-label={t('status.loading')}
        className='flex flex-col gap-3'
      >
        <Skeleton className='h-16 w-full' />
        <Skeleton className='h-5 w-2/3' />
      </div>
    );

  return (
    <section
      aria-label={t('tasks.timeline.label')}
      className='flex flex-col gap-3'
    >
      <h2 className='text-sm font-semibold'>{t('tasks.timeline.label')}</h2>
      <OlderEntriesButton timeline={timeline} onLoad={loadOlder} />
      {entries.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('tasks.timeline.empty')}
        </p>
      ) : (
        // Activity running on sits closer together and joins its dots with a line, as a ticket's does: down to the bottom
        // of one, and up through the gap from the top of the next.
        <ol
          ref={listRef}
          className='flex flex-col gap-3 [&>[data-activity]+[data-activity]]:-mt-1.5 [&>[data-activity]+[data-activity]_[data-activity-rail]]:-top-1.5 [&>[data-activity]:has(+[data-activity])_[data-activity-rail]]:bottom-0'
        >
          {entries.map((entry, index) => {
            const actor =
              entry.actor?.name ??
              (entry.actorId ? refs.users[entry.actorId]?.name : undefined) ??
              (entry.actorType === 'system'
                ? t('tickets.timeline.system')
                : t('tickets.timeline.someone'));
            return (
              <li
                key={entry.id}
                ref={index === 0 ? firstRef : undefined}
                data-entry-id={entry.id}
                data-activity={entry.type === 'note' ? undefined : ''}
                tabIndex={-1}
                className='outline-none'
              >
                {entry.type === 'note' ? (
                  <TaskComment
                    actorId={entry.actorId}
                    actor={actor}
                    at={entry.at}
                    files={entry.files}
                  >
                    {entry.content ?? ''}
                  </TaskComment>
                ) : (
                  // What happened to the task, not said by anyone, as a ticket's activity reads: small and muted, its
                  // dot in the avatars' column on its first line, its time running on after the words.
                  <div className='flex items-start gap-2 text-xs text-muted-foreground'>
                    <span
                      className='relative w-6 shrink-0 self-stretch'
                      aria-hidden='true'
                    >
                      {/* No length of its own: the list's rules stretch it to the activity beside it. */}
                      <span
                        data-activity-rail=''
                        className='absolute inset-x-0 top-[0.5lh] bottom-[calc(100%-0.5lh)] mx-auto w-px bg-muted-foreground/30'
                      />
                      <span className='relative flex h-[1lh] items-center justify-center'>
                        {/* The background hides the line just around the dot. */}
                        <span className='rounded-full bg-background p-1'>
                          <span className='block size-1.5 rounded-full bg-muted-foreground/60' />
                        </span>
                      </span>
                    </span>
                    {/* The time runs on after the words rather than holding a column, so a long line wraps as text. */}
                    <p className='min-w-0 flex-1 break-words'>
                      <TitleChange
                        action={entry.action}
                        changes={entry.changes}
                      >
                        {taskActivitySentence(entry, refs, actor, t, format)}
                      </TitleChange>
                      <RelativeTime
                        at={entry.at}
                        full={format.fullDateTime(entry.at)}
                        className='ml-2.5 whitespace-nowrap'
                      />
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/**
 * A comment as a conversation shows one (as NocoCRM's do): the writer's avatar, name and time on a line, the text under
 * it in line with the name, files after it; no frame, so the history reads as one thread.
 */
function TaskComment({
  actorId,
  actor,
  at,
  files,
  children,
}: {
  readonly actorId: string | null;
  readonly actor: string;
  readonly at: string;
  readonly files: readonly AttachedFile[] | undefined;
  readonly children: string;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  return (
    <article
      aria-label={t('tasks.timeline.note')}
      className='flex min-w-0 flex-col gap-1'
    >
      <header className='flex min-w-0 items-center gap-2 text-sm'>
        <InitialAvatar
          id={actorId ?? actor}
          name={actor}
          size='sm'
          className='data-[size=sm]:size-6'
        />
        <span className='min-w-0 truncate font-medium'>{actor}</span>
        <RelativeTime
          at={at}
          full={format.fullDateTime(at)}
          className='shrink-0 text-xs text-muted-foreground'
        />
      </header>
      <div className='min-w-0 pl-8'>
        {children.trim() ? (
          // Folded past five lines, or past twenty when files are written into it so an image is not cut at once; a
          // click unfolds it, a click on an image still opens its preview.
          <LongText lines={hasInlineFiles(children) ? 20 : 5}>
            <EntryMarkdown files={files}>{children}</EntryMarkdown>
          </LongText>
        ) : null}
        <EntryFiles files={filesOutsideText(files, children)} />
      </div>
    </article>
  );
}
