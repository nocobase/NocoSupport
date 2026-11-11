import {
  type TimelineState,
  useEntryTimeline,
} from '../../tickets/detail/timeline-data.js';
import type { TicketFormat } from '../../tickets/format.js';
import { dueText } from '../due.js';
import { platformCopyKey } from '../platform-copy.js';
import type { TaskEntry, TaskEntryRefs } from '../types.js';

const EMPTY_REFS: TaskEntryRefs = { users: {}, tickets: {} };
function mergeRefs(a: TaskEntryRefs, b: TaskEntryRefs): TaskEntryRefs {
  return {
    users: { ...a.users, ...b.users },
    tickets: { ...a.tickets, ...b.tickets },
  };
}

export type TaskTimelineState = TimelineState<TaskEntry, TaskEntryRefs>;

/** The task's history, newest page first, older pages on request (`GET /tasks/:id/entries`). */
export function useTaskTimeline(taskId: string): TaskTimelineState {
  return useEntryTimeline<TaskEntry, TaskEntryRefs>(
    `tasks/${encodeURIComponent(taskId)}/entries`,
    EMPTY_REFS,
    mergeRefs,
  );
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** An activity entry as one sentence, every id named through the refs that came with it (design §7). */
export function taskActivitySentence(
  entry: TaskEntry,
  refs: TaskEntryRefs,
  actor: string,
  t: Translate,
  format: TicketFormat,
): string {
  const change = (field: string) =>
    (entry.changes ?? []).find((item) => item.field === field);
  const user = (id: unknown) =>
    typeof id === 'string'
      ? (refs.users[id]?.name ?? t('tickets.timeline.someone'))
      : '—';
  const status = (value: unknown) =>
    value === 'todo' || value === 'done' ? t(`tasks.status.${value}`) : '—';
  const ticket = (value: unknown) => {
    // The server names a ticket by its id through `refs.tickets`; an older entry may carry the ticket itself.
    if (typeof value === 'string')
      return refs.tickets[value]
        ? format.number(refs.tickets[value].number)
        : '—';
    if (value && typeof value === 'object' && 'number' in value)
      return format.number(Number(value.number));
    return '—';
  };
  switch (entry.action) {
    case 'created':
      return t('tasks.activity.created', { actor });
    case 'titleChanged': {
      const title = change('title');
      return t('tasks.activity.titleChanged', {
        actor,
        to: typeof title?.to === 'string' ? title.to : '',
      });
    }
    case 'descriptionChanged':
      return t('tasks.activity.descriptionChanged', { actor });
    case 'ownerChanged': {
      const owner = change('ownerId');
      return t('tasks.activity.ownerChanged', {
        actor,
        from: user(owner?.from),
        to: user(owner?.to),
      });
    }
    case 'dueChanged': {
      const due = change('dueAt');
      return typeof due?.to === 'string'
        ? t('tasks.activity.dueChanged', {
            actor,
            to: dueText(format, due.to),
          })
        : t('tasks.activity.dueCleared', { actor });
    }
    case 'statusChanged': {
      const value = change('status');
      return t('tasks.activity.statusChanged', {
        actor,
        from: status(value?.from),
        to: status(value?.to),
      });
    }
    case 'ticketLinked':
    case 'ticketUnlinked': {
      const value = change('ticketId');
      return t(`tasks.activity.${entry.action}`, {
        actor,
        number: ticket(value?.to ?? value?.from),
      });
    }
    case 'externalLinked':
    case 'externalUnlinked': {
      const linked = entry.action === 'externalLinked';
      const key = change('externalKey')?.[linked ? 'to' : 'from'];
      const url = change('externalUrl')?.[linked ? 'to' : 'from'];
      // Older entries kept no address; they read as an issue.
      const pull = typeof url === 'string' && /\/pull\/\d+/u.test(url);
      // Which platform it was on: as the entry says, or, for one written before it did, as its address says.
      const platform =
        change('externalPlatform')?.[linked ? 'to' : 'from'] ??
        platformOfUrl(url);
      return t(`tasks.activity.${entry.action}${pull ? 'Pull' : ''}`, {
        actor,
        key: typeof key === 'string' ? key : '',
        platform: t(
          platformCopyKey(
            typeof platform === 'string' ? platform : undefined,
            'name',
          ),
        ),
      });
    }
    case 'externalUpdated': {
      const title = change('title');
      return title
        ? t('tasks.activity.externalTitle', {
            actor,
            to: typeof title.to === 'string' ? title.to : '',
          })
        : t('tasks.activity.externalDescription', { actor });
    }
    default:
      return t('tasks.activity.fallback', { actor });
  }
}

/**
 * The platform an issue's address is on, for a timeline entry written before entries said so; GitHub, the first, for
 * one with no address.
 */
function platformOfUrl(url: unknown): string {
  if (typeof url !== 'string') return 'github';
  if (/^https?:\/\/(?:www\.)?linear\.app\//u.test(url)) return 'linear';
  if (/\.atlassian\.net\/|\/browse\/[A-Z][A-Z0-9]*-\d+/u.test(url))
    return 'jira';
  // NocoBase Studio's issue pages name an issue by its identifier, where GitHub's have a number.
  if (/\/issues\/[A-Za-z][A-Za-z0-9]*-\d+/u.test(url)) return 'studio';
  return 'github';
}
