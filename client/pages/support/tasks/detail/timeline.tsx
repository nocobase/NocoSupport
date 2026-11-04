import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { HistoryIcon, NotebookPenIcon, SettingsIcon } from 'lucide-react';
import { type ReactElement, useRef } from 'react';

import { Skeleton } from '#components/ui/skeleton';

import { relativeTime } from '../../list-row-styles.js';
import { LoadError } from '../../load-error.js';
import { useTicketFormat } from '../../tickets/format.js';
import {
  MessageCard,
  OlderEntriesButton,
} from '../../tickets/detail/timeline.js';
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
  const { locale } = useLocale();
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
        <ol ref={listRef} className='flex flex-col gap-3'>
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
                tabIndex={-1}
                className='outline-none'
              >
                {entry.type === 'note' ? (
                  <MessageCard
                    icon={<NotebookPenIcon />}
                    label={t('tasks.timeline.note')}
                    meta={[actor]}
                    at={entry.at}
                    format={format}
                    files={entry.files}
                  >
                    {entry.content ?? ''}
                  </MessageCard>
                ) : (
                  <div className='flex items-start gap-2 px-1 text-sm text-muted-foreground'>
                    <span className='mt-0.5 [&_svg]:size-4' aria-hidden='true'>
                      {entry.actorType === 'system' ? (
                        <SettingsIcon />
                      ) : (
                        <HistoryIcon />
                      )}
                    </span>
                    <p className='min-w-0 flex-1 break-words'>
                      {taskActivitySentence(entry, refs, actor, t, format)}
                      <span aria-hidden='true'> · </span>
                      <time
                        dateTime={entry.at}
                        title={format.fullDateTime(entry.at)}
                      >
                        {relativeTime(entry.at, locale)}
                      </time>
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
