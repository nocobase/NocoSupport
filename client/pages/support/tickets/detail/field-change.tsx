import type { ReactNode } from 'react';

import { PriorityBadge, TagBadge } from '../../badges.js';
import { PRIORITIES, type Priority } from '../../values.js';
import type { Entry, EntryRefs } from '../types.js';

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

/** A stretch of a sentence's own words; nothing when the sentence has none there. */
const words = (key: string, text: string): ReactNode =>
  text.trim() ? <span key={key}>{text.trim()}</span> : null;

/**
 * A change of tags or of priority as the timeline tells it: the same sentence its words make, with each tag and
 * priority drawn as its badge, mark and name, as they show on the ticket and its lists. The pieces are siblings for a
 * wrapping row; null for any other entry, which stays plain words. A badge's wrapper is a flex box: an inline one
 * would bring a line box that lifts its text off the words beside it.
 */
export function fieldChangeParts(
  entry: Entry,
  refs: EntryRefs,
  actor: string,
  t: Translate,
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
            <TagBadge tag={refs.tags[id] ?? { name: '—', color: 'gray' }} />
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
    const [lead = '', between = '', rest = ''] = t(
      'tickets.activity.priorityChanged',
      { actor, from: FIRST, to: SECOND },
    ).split(new RegExp(`${FIRST}|${SECOND}`, 'u'));
    const badge = (key: string, value: unknown, now: boolean) =>
      isPriority(value) ? (
        <span key={key} className={now ? 'flex text-foreground' : 'flex'}>
          <PriorityBadge priority={value} />
        </span>
      ) : (
        <span key={key}>{t('tickets.activity.none')}</span>
      );
    return [
      words('lead', lead),
      badge('from', priority.from, false),
      words('between', between),
      badge('to', priority.to, true),
      words('rest', rest),
    ];
  }
  return null;
}
