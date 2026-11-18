import { useTranslation } from '@nocobase/i18n/client';
import { SparklesIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { PriorityBadge, TagBadge } from '../../badges.js';
import { RelativeTime } from '../../relative-time.js';
import { PRIORITIES, type Priority } from '../../values.js';
import type { TicketFormat } from '../format.js';
import type { Entry, EntryRefs } from '../types.js';
import { AgentSource } from './agent-source.js';
import { type Triage, triageSentence } from './agent-triage-data.js';

/**
 * A triage between the timeline's entries, drawn as an activity is, with its reason a click away. Staff only. A
 * triage that set tags or a priority is told by those changes, written as the agent's own entries, and has no line
 * here (`useTriages` leaves it out): this is the triage that found nothing to set, and those from when a person
 * decided what triage proposed.
 */
export function TriageActivity({
  triage,
  format,
}: {
  readonly triage: Triage;
  readonly format: TicketFormat;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div className='flex items-start gap-2 text-xs text-muted-foreground'>
      <span className='relative w-8 shrink-0 self-stretch' aria-hidden='true'>
        <span
          data-activity-rail=''
          className='absolute top-[0.5lh] bottom-[calc(100%-0.5lh)] inset-x-0 mx-auto w-px bg-muted-foreground/30'
        />
        <span className='relative flex h-[1lh] items-center justify-center'>
          <span className='rounded-full bg-background p-0.5'>
            <SparklesIcon className='size-3' />
          </span>
        </span>
      </span>
      <div className='min-w-0 flex-1 px-3'>
        {/* The time runs on after the words, as an activity's does. */}
        <p className='break-words'>
          {triageSentence(triage, t)}
          <RelativeTime
            at={triage.at}
            full={format.fullDateTime(triage.at)}
            className='ml-2.5 whitespace-nowrap'
          />
        </p>
        {/* What started it, and how it got there a click away. */}
        <AgentSource
          className='mt-0.5 flex'
          source={triage}
          target={{ runId: triage.runId }}
        />
        {triage.reason ? (
          <details className='group mt-0.5'>
            <summary className='w-fit cursor-pointer select-none hover:text-primary'>
              {t('ticketAgent.triage.reason')}
            </summary>
            <p className='mt-1 break-words whitespace-pre-wrap'>
              {triage.reason}
            </p>
          </details>
        ) : null}
      </div>
    </div>
  );
}

/** The ids a change of a list holds, on either side. */
const idsOf = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((id): id is string => typeof id === 'string')
    : [];

/**
 * What a triage set on its ticket, as one line: the entries it wrote, a change of tags and a change of priority,
 * told together, with what started it, its process and its reason a click away. Each change stays an entry of its
 * own for the API and webhooks; the timeline reads them as the one thing they were.
 */
export function TriageRecord({
  entries,
  triage,
  refs,
  format,
}: {
  /** The run's entries on this page of the timeline, oldest first. */
  readonly entries: readonly Entry[];
  /** The triage itself, for its reason: absent until it is read, or from an older server. */
  readonly triage?: Triage;
  readonly refs: EntryRefs;
  readonly format: TicketFormat;
}): ReactElement {
  const { t } = useTranslation();
  const [first] = entries;
  const change = (field: string) =>
    entries
      .flatMap((entry) => entry.changes ?? [])
      .find((item) => item.field === field);
  const tags = change('tagIds');
  const before = idsOf(tags?.from);
  const added = idsOf(tags?.to).filter((id) => !before.includes(id));
  const priority = change('priority');
  const isPriority = (value: unknown): value is Priority =>
    PRIORITIES.some((one) => one === value);
  return (
    <div className='flex items-start gap-2 text-xs text-muted-foreground'>
      <span className='relative w-8 shrink-0 self-stretch' aria-hidden='true'>
        <span
          data-activity-rail=''
          className='absolute top-[0.5lh] bottom-[calc(100%-0.5lh)] inset-x-0 mx-auto w-px bg-muted-foreground/30'
        />
        <span className='relative flex h-[1lh] items-center justify-center'>
          <span className='rounded-full bg-background p-0.5'>
            <SparklesIcon className='size-3' />
          </span>
        </span>
      </span>
      <div className='min-w-0 flex-1 px-3'>
        {/* Tags and the priority as they show everywhere else, with their marks, so they read at a glance. Each badge's
            wrapper is a flex box: an inline one would bring a line box that lifts its text off the words beside it. */}
        <p className='flex flex-wrap items-center gap-x-1.5 gap-y-0.5 break-words'>
          {/* The name runs straight into what it did first, as one phrase: no gap after its colon. */}
          <span>
            {t('ticketAgent.triage.did', {
              actor: t('tickets.timeline.agents.triage'),
            })}
            {t(
              added.length
                ? 'ticketAgent.triage.didTags'
                : 'ticketAgent.triage.didPriority',
            )}
          </span>
          {added.length ? (
            <>
              {added.map((id) => (
                <span key={id} className='flex text-foreground'>
                  <TagBadge
                    tag={refs.tags[id] ?? { name: '—', color: 'gray' }}
                  />
                </span>
              ))}
            </>
          ) : null}
          {priority ? (
            <>
              {added.length ? (
                // The comma closes the tags, hugging the last of them, and runs straight into the next words.
                <span className='-ml-1.5'>
                  {t('ticketAgent.triage.didSeparator')}
                  {t('ticketAgent.triage.didPriority')}
                </span>
              ) : null}
              {isPriority(priority.from) ? (
                <PriorityBadge priority={priority.from} />
              ) : (
                <span>{t('tickets.activity.none')}</span>
              )}
              <span aria-hidden='true'>→</span>
              {isPriority(priority.to) ? (
                <span className='flex text-foreground'>
                  <PriorityBadge priority={priority.to} />
                </span>
              ) : (
                <span>{t('tickets.activity.none')}</span>
              )}
            </>
          ) : null}
          <RelativeTime
            at={first.at}
            full={format.fullDateTime(first.at)}
            className='whitespace-nowrap'
          />
        </p>
        <AgentSource
          className='mt-0.5 flex'
          source={first}
          target={first.agentRunId ? { runId: first.agentRunId } : null}
        />
        {triage?.reason ? (
          <details className='group mt-0.5'>
            <summary className='w-fit cursor-pointer select-none hover:text-primary'>
              {t('ticketAgent.triage.reason')}
            </summary>
            <p className='mt-1 break-words whitespace-pre-wrap'>
              {triage.reason}
            </p>
          </details>
        ) : null}
      </div>
    </div>
  );
}
