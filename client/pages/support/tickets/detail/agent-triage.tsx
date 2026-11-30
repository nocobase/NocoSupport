import { useTranslation } from '@nocobase/i18n/client';
import { SparklesIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';

import { PriorityBadge, TagBadge } from '../../badges.js';
import { RelativeTime } from '../../relative-time.js';
import { PRIORITIES, type Priority } from '../../values.js';
import type { TicketFormat } from '../format.js';
import type { Entry, EntryRefs, TagRef } from '../types.js';
import { ProcessName } from './agent-source.js';
import { type Triage, triageSentence } from './agent-triage-data.js';

/**
 * A triage between the timeline's entries, drawn as an activity is, with its process, where its reason is, a click
 * away. Staff only. A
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
            <SparklesIcon className='block size-3.5' />
          </span>
        </span>
      </span>
      <div className='min-w-0 flex-1 px-3'>
        {/* The time runs on after the words, as an activity's does; the agent's name in them is the way into how it
            got there. A triage starts one way, as a ticket comes in, so the line does not say what started it. */}
        <p className='break-words'>
          <NamedSentence
            text={triageSentence(triage, t)}
            name={t('tickets.timeline.agents.triage')}
            runId={triage.runId}
          />
          <RelativeTime
            at={triage.at}
            full={format.fullDateTime(triage.at)}
            className='ml-2.5 whitespace-nowrap'
          />
        </p>
      </div>
    </div>
  );
}

/**
 * A sentence with the agent's name in it, the name the way into its process (`ProcessName`): the sentences are whole
 * strings in each language, so the name is found in the words rather than put in by a marker. Not found, the words
 * alone.
 */
function NamedSentence({
  text,
  name,
  runId,
}: {
  readonly text: string;
  readonly name: string;
  readonly runId?: string | null;
}): ReactElement {
  const at = name ? text.indexOf(name) : -1;
  if (at < 0 || !runId) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <ProcessName runId={runId}>{name}</ProcessName>
      {text.slice(at + name.length)}
    </>
  );
}

/** The ids a change of a list holds, on either side. */
const idsOf = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((id): id is string => typeof id === 'string')
    : [];

const isPriority = (value: unknown): value is Priority =>
  PRIORITIES.some((one) => one === value);

/** What a triage set: the tags it added, and the priority it moved from and to. */
export interface TriageSetValues {
  readonly tags: readonly Pick<TagRef, 'name' | 'color'>[];
  readonly priority: { readonly from: unknown; readonly to: unknown } | null;
}

/**
 * What a triage set, as a phrase: "added the tags …, changed the priority … → …", the tags and the priority as
 * their badges, mark and name. The pieces are siblings for a wrapping row, after `lead` when it is given (the name of
 * who did it, which runs straight into the first words). Each badge's wrapper is a flex box: an inline one would bring
 * a line box that lifts its text off the words beside it.
 */
export function TriageSet({
  set,
  lead = '',
}: {
  readonly set: TriageSetValues;
  readonly lead?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const { tags, priority } = set;
  return (
    <>
      <span>
        {lead}
        {t(
          tags.length
            ? 'ticketAgent.triage.didTags'
            : 'ticketAgent.triage.didPriority',
        )}
      </span>
      {tags.map((tag, index) => (
        <span key={tag.name} className='flex'>
          <span className='flex text-foreground'>
            {/* At the size of the words it stands among: the timeline's small line, or a drawer's larger one. */}
            <TagBadge tag={tag} inline />
          </span>
          {/* The comma closes the tags and stays with the last of them, so a narrow row never wraps it to the head
              of the next line. */}
          {priority && index === tags.length - 1 ? (
            <Separator text={t('ticketAgent.triage.didSeparator')} />
          ) : null}
        </span>
      ))}
      {priority ? (
        <>
          {tags.length ? (
            <span>{t('ticketAgent.triage.didPriority')}</span>
          ) : null}
          {isPriority(priority.from) ? (
            <PriorityBadge priority={priority.from} inline />
          ) : (
            <span>{t('tickets.activity.none')}</span>
          )}
          <span aria-hidden='true'>→</span>
          {isPriority(priority.to) ? (
            <span className='flex text-foreground'>
              <PriorityBadge priority={priority.to} inline />
            </span>
          ) : (
            <span>{t('tickets.activity.none')}</span>
          )}
        </>
      ) : null}
    </>
  );
}

/**
 * What a triage set on its ticket, as one line: the entries it wrote, a change of tags and a change of priority,
 * told together, with what started it and its process a click away, where its reason is. Each change stays an entry
 * of its own for the API and webhooks; the timeline reads them as the one thing they were.
 */
export function TriageRecord({
  entries,
  refs,
  format,
}: {
  /** The run's entries on this page of the timeline, oldest first. */
  readonly entries: readonly Entry[];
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
  return (
    <div className='flex items-start gap-2 text-xs text-muted-foreground'>
      <span className='relative w-8 shrink-0 self-stretch' aria-hidden='true'>
        <span
          data-activity-rail=''
          className='absolute top-[0.5lh] bottom-[calc(100%-0.5lh)] inset-x-0 mx-auto w-px bg-muted-foreground/30'
        />
        <span className='relative flex h-[1lh] items-center justify-center'>
          <span className='rounded-full bg-background p-0.5'>
            <SparklesIcon className='block size-3.5' />
          </span>
        </span>
      </span>
      <div className='min-w-0 flex-1 px-3'>
        <p className='flex flex-wrap items-center gap-x-1.5 gap-y-0.5 break-words'>
          <TriageSet
            lead={
              <NamedSentence
                text={t('ticketAgent.triage.did', {
                  actor: t('tickets.timeline.agents.triage'),
                })}
                name={t('tickets.timeline.agents.triage')}
                runId={first.agentRunId}
              />
            }
            set={{
              tags: added.map(
                (id) => refs.tags[id] ?? { name: '—', color: 'gray' },
              ),
              priority: priority
                ? { from: priority.from, to: priority.to }
                : null,
            }}
          />
          <RelativeTime
            at={first.at}
            full={format.fullDateTime(first.at)}
            className='whitespace-nowrap'
          />
        </p>
      </div>
    </div>
  );
}

/**
 * The mark between the tags and the priority. A full-width one (Chinese `，`) carries its own space, so the row's gap
 * after it is taken back; a narrow one (`,`) keeps the gap as the space after it.
 */
function Separator({ text }: { readonly text: string }): ReactElement {
  return (
    <span
      className={
        /[\u3000-\u303f\uff00-\uffef]\s*$/u.test(text) ? '-me-1.5' : undefined
      }
    >
      {text}
    </span>
  );
}
