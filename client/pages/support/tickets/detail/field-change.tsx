import type { ReactNode } from 'react';

import { cn } from 'cn';

import { PriorityBadge, TagBadge } from '../../badges.js';
import { InitialAvatar } from '../../initial-avatar.js';
import { PRIORITIES, type Priority } from '../../values.js';
import type { TicketFormat } from '../format.js';
import { SubstatusIcon } from '../substatus-icon.js';
import type { Entry, EntryRefs, TicketState } from '../types.js';
import type { MergedEntry } from './activity-merge.js';

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** Stand in for a value while a sentence is translated, so its badge can take the value's place in any word order. */
const FIRST = '\u0001';
const SECOND = '\u0002';

const idsOf = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((id): id is string => typeof id === 'string')
    : [];

const isPriority = (value: unknown): value is Priority =>
  PRIORITIES.some((one) => one === value);

const isState = (value: unknown): value is TicketState =>
  value === 'open' || value === 'paused' || value === 'done';

/**
 * A stretch of a sentence's own words; nothing when the sentence has none there. A full-width colon or comma already
 * ends in half a character of space, so words ending in one take back the row's gap rather than standing twice as
 * far from what follows.
 */
const words = (key: string, text: string): ReactNode => {
  const own = text.trim();
  if (!own) return null;
  return (
    <span key={key} className={/[：，]$/u.test(own) ? '-mr-1.5' : undefined}>
      {own}
    </span>
  );
};

const fieldIn = (one: Entry, field: string) =>
  one.changes?.find((item) => item.field === field);

/**
 * The values a field took, oldest first: where it was, then where each change put it. One change gives two; a run told
 * as one (`mergeFieldChanges`) gives each in turn.
 */
function valuesOf(
  entry: Entry,
  valueOf: (one: Entry, side: 'from' | 'to') => unknown,
): unknown[] {
  const run = (entry as MergedEntry).merged ?? [entry];
  return [valueOf(run[0], 'from'), ...run.map((one) => valueOf(one, 'to'))];
}

/**
 * A sentence saying a field went from one value to another, with the values drawn, each in turn and an arrow between:
 * its words before the first, between each and after the last as the translation has them. The last is the field now.
 */
function inTurn(
  sentence: string,
  values: readonly unknown[],
  draw: (key: string, value: unknown, now: boolean) => ReactNode,
): ReactNode[] {
  const [lead = '', between = '', rest = ''] = sentence.split(
    new RegExp(`${FIRST}|${SECOND}`, 'u'),
  );
  return [
    words('lead', lead),
    ...values.flatMap((value, index) => [
      index ? words(`between-${index}`, between) : null,
      draw(`value-${index}`, value, index === values.length - 1),
    ]),
    words('rest', rest),
  ];
}

/** A person as the timeline names them: their avatar, then their name; nobody, said so. */
function person(
  key: string,
  refs: EntryRefs,
  id: unknown,
  now: boolean,
  t: Translate,
): ReactNode {
  if (typeof id !== 'string')
    return <span key={key}>{t('tickets.unassigned')}</span>;
  const name = refs.users[id]?.name ?? t('tickets.timeline.someone');
  return (
    <span
      key={key}
      className={cn('flex items-center gap-1', now && 'text-foreground')}
    >
      <InitialAvatar
        id={id}
        name={name}
        size='sm'
        className='shrink-0 data-[size=sm]:size-4'
      />
      {name}
    </span>
  );
}

/**
 * A change of tags, of priority, of status, of the owner or of the participants as the timeline tells it: the same
 * sentence its words make, with each tag, priority and status drawn as its badge, mark and name, each person with their
 * avatar, as they show on the ticket and its lists. The pieces are siblings for a
 * wrapping row; null for any other entry, which stays plain words. A badge's wrapper is a flex box: an inline one
 * would bring a line box that lifts its text off the words beside it.
 */
export function fieldChangeParts(
  entry: Entry,
  refs: EntryRefs,
  actor: string,
  t: Translate,
  format?: TicketFormat,
): ReactNode[] | null {
  const change = (field: string) =>
    entry.changes?.find((item) => item.field === field);
  if (entry.action === 'tagsChanged') {
    const tags = change('tagIds');
    const before = idsOf(tags?.from);
    const after = idsOf(tags?.to);
    const badges = (key: string, ids: readonly string[], kept: boolean) => {
      if (!ids.length) return [];
      const [lead = '', rest = ''] = t(`tickets.activity.${key}`, {
        actor,
        names: FIRST,
      }).split(FIRST);
      return [
        words(`${key}-lead`, lead),
        ...ids.map((id) => (
          // A tag taken off stays quiet; one put on stands out as the ticket's tags do.
          <span
            key={`${key}-${id}`}
            className={kept ? 'flex text-foreground' : 'flex'}
          >
            <TagBadge
              tag={refs.tags[id] ?? { name: '—', color: 'gray' }}
              inline
            />
          </span>
        )),
        words(`${key}-rest`, rest),
      ];
    };
    const parts = [
      ...badges(
        'tagsAdded',
        after.filter((id) => !before.includes(id)),
        true,
      ),
      ...badges(
        'tagsRemoved',
        before.filter((id) => !after.includes(id)),
        false,
      ),
    ];
    return parts.length ? parts : null;
  }
  if (entry.action === 'priorityChanged') {
    const priority = change('priority');
    if (!priority) return null;
    const badge = (key: string, value: unknown, now: boolean) =>
      isPriority(value) ? (
        <span key={key} className={now ? 'flex text-foreground' : 'flex'}>
          <PriorityBadge priority={value} inline />
        </span>
      ) : (
        <span key={key}>{t('tickets.activity.none')}</span>
      );
    return inTurn(
      t('tickets.activity.priorityChanged', { actor, from: FIRST, to: SECOND }),
      valuesOf(entry, (one, side) => fieldIn(one, 'priority')?.[side]),
      badge,
    );
  }
  if (entry.action === 'assigned') {
    // An assignment rule's names the rule in its own words.
    if (change('assignmentRuleId') || change('assignmentRuleName')) return null;
    const owner = change('ownerId');
    if (!owner) return null;
    const merged = (entry as MergedEntry).merged;
    if (!merged && owner.to === null && owner.from) {
      const [lead = '', rest = ''] = t('tickets.activity.unassigned', {
        actor,
        from: FIRST,
      }).split(FIRST);
      return [
        words('lead', lead),
        person('from', refs, owner.from, false, t),
        words('rest', rest),
      ];
    }
    return inTurn(
      t('tickets.activity.assigned', { actor, from: FIRST, to: SECOND }),
      valuesOf(entry, (one, side) => fieldIn(one, 'ownerId')?.[side]),
      (key, value, now) => person(key, refs, value, now, t),
    );
  }
  if (entry.action === 'participantsChanged') {
    const people = change('participantIds');
    const before = idsOf(people?.from);
    const after = idsOf(people?.to);
    const named = (key: string, ids: readonly string[], kept: boolean) => {
      if (!ids.length) return [];
      const [lead = '', rest = ''] = t(`tickets.activity.${key}`, {
        actor,
        names: FIRST,
      }).split(FIRST);
      return [
        words(`${key}-lead`, lead),
        ...ids.map((id) => person(`${key}-${id}`, refs, id, kept, t)),
        words(`${key}-rest`, rest),
      ];
    };
    const parts = [
      ...named(
        'participantsAdded',
        after.filter((id) => !before.includes(id)),
        true,
      ),
      ...named(
        'participantsRemoved',
        before.filter((id) => !after.includes(id)),
        false,
      ),
    ];
    return parts.length ? parts : null;
  }
  if (entry.action === 'statusChanged' || entry.action === 'substatusChanged') {
    // The sub-status says it all; its status is for an entry whose sub-status is gone.
    const badge = (key: string, state: unknown, id: unknown, now: boolean) => {
      const known = typeof id === 'string' ? refs.substatuses[id] : undefined;
      const of = known?.status ?? (isState(state) ? state : undefined);
      if (!of) return <span key={key}>{t('tickets.activity.none')}</span>;
      return (
        <span
          key={key}
          className={
            now
              ? 'flex items-center gap-1 text-foreground'
              : 'flex items-center gap-1'
          }
        >
          <SubstatusIcon
            status={of}
            substatusKey={known?.key}
            className='size-3.5'
          />
          {known && format
            ? format.substatusName(known)
            : t(`tickets.status.${of}`)}
        </span>
      );
    };
    // Why it was postponed, if someone said.
    const reason = change('pausedReason')?.to;
    return [
      ...inTurn(
        t(`tickets.activity.${entry.action}`, {
          actor,
          from: FIRST,
          to: SECOND,
        }),
        valuesOf(entry, (one, side) => [
          fieldIn(one, 'status')?.[side],
          fieldIn(one, 'substatusId')?.[side],
        ]),
        (key, value, now) => {
          const [state, id] = value as [unknown, unknown];
          return badge(key, state, id, now);
        },
      ),
      typeof reason === 'string' && reason
        ? words('reason', t('tickets.activity.pausedReason', { reason }))
        : null,
    ];
  }
  return null;
}
