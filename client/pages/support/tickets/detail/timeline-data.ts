import { useApiClient } from '@nocobase/app-client';
import { useCallback, useEffect, useRef, useState } from 'react';

import { BUILT_IN_ITEMS } from '../../approvals/types.js';
import type { TicketFormat } from '../format.js';
import type { Entry, EntryRefs, TicketState } from '../types.js';
import type { MergedEntry } from './activity-merge.js';

const PAGE = 50;
const EMPTY_REFS: EntryRefs = {
  users: {},
  tags: {},
  substatuses: {},
  services: {},
  tasks: {},
};

function mergeRefs(a: EntryRefs, b: EntryRefs): EntryRefs {
  return {
    users: { ...a.users, ...b.users },
    tags: { ...a.tags, ...b.tags },
    substatuses: { ...a.substatuses, ...b.substatuses },
    services: { ...a.services, ...b.services },
    tasks: { ...a.tasks, ...b.tasks },
  };
}

/**
 * Whether an entry is what the customer said, which at the same moment comes before what was done about it: a ticket a
 * mail or a chat message opens is created after it arrives, though both are written in the same instant.
 */
const saidFirst = (entry: TimelineEntry): number =>
  (entry as { readonly type?: unknown }).type === 'customerMessage' ? 0 : 1;

/** Entries in their timeline order: by time, the customer's words first at the same time, then id. */
export function ordered<E extends TimelineEntry>(entries: readonly E[]): E[] {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  return [...byId.values()].sort((a, b) =>
    a.at !== b.at
      ? a.at < b.at
        ? -1
        : 1
      : saidFirst(a) !== saidFirst(b)
        ? saidFirst(a) - saidFirst(b)
        : a.id < b.id
          ? -1
          : 1,
  );
}

/** What any timeline entry has: the ticket's and the task's (design §3.4 of each). */
export interface TimelineEntry {
  readonly id: string;
  readonly at: string;
}

export interface TimelineState<E extends TimelineEntry = Entry, R = EntryRefs> {
  readonly entries: readonly E[] | undefined;
  readonly refs: R;
  readonly hasMore: boolean;
  readonly error: unknown;
  readonly olderLoading: boolean;
  readonly olderError: boolean;
  readonly loadOlder: () => void;
  /** Reads the newest page again and merges it with what is loaded. */
  readonly reloadNewest: () => void;
  /** Adds entries a write answered, before the next read. */
  readonly append: (entries: readonly E[]) => void;
  /** Puts an edited entry a write answered in place of the one shown. */
  readonly replaceEntry: (entry: E) => void;
  readonly retry: () => void;
}

interface EntriesPage<E, R> {
  readonly data: E[];
  readonly meta: {
    readonly hasMore: boolean;
    readonly cursor: string | null;
    readonly refs: R;
  };
}

/** The ticket's timeline, newest page first, older pages on request (`GET /tickets/:id/entries`). */
export function useTimeline(ticketId: string): TimelineState {
  return useEntryTimeline<Entry, EntryRefs>(
    `tickets/${encodeURIComponent(ticketId)}/entries`,
    EMPTY_REFS,
    mergeRefs,
  );
}

/**
 * A timeline paged backwards from the newest entry (`GET …/entries?before&limit`), shared by tickets and tasks:
 * `emptyRefs` and `merge` stable (module constants).
 */
export function useEntryTimeline<E extends TimelineEntry, R>(
  path: string,
  emptyRefs: R,
  merge: (a: R, b: R) => R,
): TimelineState<E, R> {
  const api = useApiClient();
  const [state, setState] = useState<{
    readonly entries?: E[];
    readonly refs: R;
    readonly cursor: string | null;
    readonly hasMore: boolean;
    readonly error?: unknown;
  }>({ refs: emptyRefs, cursor: null, hasMore: false });
  const [newestCount, setNewestCount] = useState(0);
  const [older, setOlder] = useState<{ loading: boolean; error: boolean }>({
    loading: false,
    error: false,
  });

  useEffect(() => {
    const controller = new AbortController();
    api
      .request<EntriesPage<E, R>>({
        path,
        query: { limit: String(PAGE) },
        signal: controller.signal,
      })
      .then(
        (body) => {
          if (controller.signal.aborted) return;
          setState((current) => {
            const first = body.data[0];
            const last = body.data.at(-1);
            const before = (a: E, b: E) =>
              a.at < b.at || (a.at === b.at && a.id < b.id);
            // The loaded older entries stay, and so do entries a write just answered that this read may not
            // include yet; the newest page replaces what it covers.
            const kept = (current.entries ?? []).filter((entry) =>
              first && last
                ? before(entry, first) || before(last, entry)
                : true,
            );
            const keepsOlder =
              first !== undefined && kept.some((entry) => before(entry, first));
            return {
              entries: ordered([...kept, ...body.data]),
              refs: merge(current.refs, body.meta.refs),
              cursor: keepsOlder ? current.cursor : body.meta.cursor,
              hasMore: keepsOlder ? current.hasMore : body.meta.hasMore,
            };
          });
        },
        (error: unknown) => {
          if (!controller.signal.aborted)
            setState((current) => ({ ...current, error }));
        },
      );
    return () => controller.abort();
  }, [api, path, newestCount, merge]);

  const cursorRef = useRef(state.cursor);
  useEffect(() => {
    cursorRef.current = state.cursor;
  }, [state.cursor]);
  const loadOlder = useCallback(() => {
    const before = cursorRef.current;
    if (!before) return;
    setOlder({ loading: true, error: false });
    api
      .request<EntriesPage<E, R>>({
        path,
        query: { limit: String(PAGE), before },
      })
      .then(
        (body) => {
          setOlder({ loading: false, error: false });
          setState((current) => ({
            ...current,
            entries: ordered([...body.data, ...(current.entries ?? [])]),
            refs: merge(current.refs, body.meta.refs),
            cursor: body.meta.cursor,
            hasMore: body.meta.hasMore,
          }));
        },
        () => setOlder({ loading: false, error: true }),
      );
  }, [api, path, merge]);

  const reloadNewest = useCallback(() => setNewestCount((n) => n + 1), []);
  const append = useCallback((entries: readonly E[]) => {
    setState((current) => ({
      ...current,
      entries: ordered([...(current.entries ?? []), ...entries]),
    }));
  }, []);
  const replaceEntry = useCallback((entry: E) => {
    setState((current) => ({
      ...current,
      entries: current.entries?.map((item) =>
        item.id === entry.id ? entry : item,
      ),
    }));
  }, []);
  const retry = useCallback(() => {
    setState((current) => ({ ...current, error: undefined }));
    setNewestCount((n) => n + 1);
  }, []);

  return {
    entries: state.entries,
    refs: state.refs,
    hasMore: state.hasMore,
    error: state.entries ? undefined : state.error,
    olderLoading: older.loading,
    olderError: older.error,
    loadOlder,
    reloadNewest,
    append,
    replaceEntry,
    retry,
  };
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

function idsOf(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

/** An activity entry as sentences, every id and key translated through the refs that came with it (design §3.4). */
const BUILT_IN_ITEM_KEYS = new Set<string>(BUILT_IN_ITEMS);
/** Amounts with separators and two decimals; Chinese and English write them alike, so no locale is needed here. */
const AMOUNT = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function activitySentences(
  entry: Entry,
  refs: EntryRefs,
  actor: string,
  t: Translate,
  format: TicketFormat,
): string[] {
  const changes = entry.changes ?? [];
  const change = (field: string) =>
    changes.find((item) => item.field === field);
  // A task by its number and its title as written then, as its own page names it; by title alone once it is deleted.
  const taskRef = (): string => {
    const title = change('taskTitle');
    const text =
      typeof title?.to === 'string'
        ? title.to
        : typeof title?.from === 'string'
          ? title.from
          : '—';
    const id = change('taskId');
    const taskId =
      typeof id?.to === 'string'
        ? id.to
        : typeof id?.from === 'string'
          ? id.from
          : undefined;
    const number = taskId ? refs.tasks?.[taskId]?.number : undefined;
    return number === undefined
      ? t('tickets.activity.taskRefTitle', { title: text })
      : t('tickets.activity.taskRef', {
          number: t('tasks.numberLabel', { number }),
          title: text,
        });
  };
  const user = (id: unknown) =>
    typeof id === 'string'
      ? (refs.users[id]?.name ?? t('tickets.timeline.someone'))
      : t('tickets.unassigned');
  const substatus = (id: unknown) =>
    typeof id === 'string' && refs.substatuses[id]
      ? format.substatusName(refs.substatuses[id])
      : null;
  // The sub-status says it all; its status is for an entry whose sub-status is gone.
  const state = (value: unknown, substatusId: unknown) =>
    substatus(substatusId) ??
    (typeof value === 'string' && ['open', 'paused', 'done'].includes(value)
      ? t(`tickets.status.${value as TicketState}`)
      : t('tickets.activity.none'));
  const names = (ids: string[], of: (id: string) => string) =>
    ids.map(of).join(t('tickets.activity.separator'));
  const sep = (from: unknown, to: unknown) => {
    const before = idsOf(from);
    const after = idsOf(to);
    return {
      added: after.filter((id) => !before.includes(id)),
      removed: before.filter((id) => !after.includes(id)),
    };
  };

  // A run of changes told as one (`mergeFieldChanges`): each value in turn, the first as it was before them.
  const run = (entry as MergedEntry).merged;
  const changeIn = (one: Entry, field: string) =>
    one.changes?.find((item) => item.field === field);
  const turns = (
    valueOf: (one: Entry, side: 'from' | 'to') => string,
  ): { from: string; to: string } | null =>
    run && run.length > 1
      ? {
          from: valueOf(run[0], 'from'),
          to: run.map((one) => valueOf(one, 'to')).join(' → '),
        }
      : null;

  /** Why it was postponed, if someone said. */
  const reasonLine = (): string[] => {
    const reason = change('pausedReason')?.to;
    return typeof reason === 'string' && reason
      ? [t('tickets.activity.pausedReason', { reason })]
      : [];
  };

  switch (entry.action) {
    case 'created':
      return [t('tickets.activity.created', { actor })];
    case 'statusChanged': {
      const status = change('status');
      const sub = change('substatusId');
      const each = turns((one, side) =>
        state(
          changeIn(one, 'status')?.[side],
          changeIn(one, 'substatusId')?.[side],
        ),
      );
      return [
        t('tickets.activity.statusChanged', {
          actor,
          ...(each ?? {
            from: state(status?.from, sub?.from),
            to: state(status?.to, sub?.to),
          }),
        }),
        ...reasonLine(),
      ];
    }
    case 'substatusChanged': {
      const sub = change('substatusId');
      return [
        t('tickets.activity.substatusChanged', {
          actor,
          from: substatus(sub?.from) ?? t('tickets.activity.none'),
          to: substatus(sub?.to) ?? t('tickets.activity.none'),
        }),
        ...reasonLine(),
      ];
    }
    case 'priorityChanged': {
      const priority = change('priority');
      const label = (value: unknown) =>
        typeof value === 'string'
          ? t(`services.priority.${value}`)
          : t('tickets.activity.none');
      return [
        t('tickets.activity.priorityChanged', {
          actor,
          ...(turns((one, side) =>
            label(changeIn(one, 'priority')?.[side]),
          ) ?? {
            from: label(priority?.from),
            to: label(priority?.to),
          }),
        }),
      ];
    }
    case 'assigned': {
      const owner = change('ownerId');
      // Assigned by an assignment rule: its name as it was then (preset workflows design §8).
      const ruleName = change('assignmentRuleName')?.to;
      if (change('assignmentRuleId') || typeof ruleName === 'string')
        return [
          typeof ruleName === 'string' && ruleName
            ? t('tickets.activity.assignedByRule', {
                rule: ruleName,
                to: user(owner?.to ?? null),
              })
            : t('tickets.activity.assignedByRuleNoName', {
                to: user(owner?.to ?? null),
              }),
        ];
      const each = turns((one, side) =>
        user(changeIn(one, 'ownerId')?.[side] ?? null),
      );
      if (each) return [t('tickets.activity.assigned', { actor, ...each })];
      if (owner && owner.to === null && owner.from)
        return [
          t('tickets.activity.unassigned', { actor, from: user(owner.from) }),
        ];
      return [
        t('tickets.activity.assigned', {
          actor,
          from: user(owner?.from ?? null),
          to: user(owner?.to ?? null),
        }),
      ];
    }
    case 'tagsChanged': {
      const tags = change('tagIds');
      const { added, removed } = sep(tags?.from, tags?.to);
      const tagName = (id: string) => refs.tags[id]?.name ?? '—';
      const sentences = [
        ...(added.length
          ? [
              t('tickets.activity.tagsAdded', {
                actor,
                names: names(added, tagName),
              }),
            ]
          : []),
        ...(removed.length
          ? [
              t('tickets.activity.tagsRemoved', {
                actor,
                names: names(removed, tagName),
              }),
            ]
          : []),
      ];
      return sentences.length
        ? sentences
        : [t('tickets.activity.fallback', { actor })];
    }
    case 'participantsChanged': {
      const people = change('participantIds');
      const { added, removed } = sep(people?.from, people?.to);
      const sentences = [
        ...(added.length
          ? [
              t('tickets.activity.participantsAdded', {
                actor,
                names: names(added, user),
              }),
            ]
          : []),
        ...(removed.length
          ? [
              t('tickets.activity.participantsRemoved', {
                actor,
                names: names(removed, user),
              }),
            ]
          : []),
      ];
      return sentences.length
        ? sentences
        : [t('tickets.activity.fallback', { actor })];
    }
    case 'serviceChanged': {
      const service = change('serviceId');
      const name = (id: unknown) =>
        typeof id === 'string'
          ? (refs.services[id]?.name ?? '—')
          : t('tickets.activity.none');
      return [
        t('tickets.activity.serviceChanged', {
          actor,
          ...(turns((one, side) =>
            name(changeIn(one, 'serviceId')?.[side]),
          ) ?? {
            from: name(service?.from),
            to: name(service?.to),
          }),
        }),
      ];
    }
    case 'titleChanged': {
      const title = change('title');
      return [
        t('tickets.activity.titleChanged', {
          actor,
          to: typeof title?.to === 'string' ? title.to : '',
        }),
      ];
    }
    case 'descriptionChanged':
      return [t('tickets.activity.descriptionChanged', { actor })];
    // The waiting-for-the-customer timeout closed the ticket (preset workflows design §8).
    case 'autoClosed': {
      const days = change('closeAfterDays')?.to;
      return [
        t('tickets.activity.autoClosed', {
          days: typeof days === 'number' ? days : '—',
        }),
      ];
    }
    // A linked task was done: the ticket went back to In progress if it waited on the team.
    case 'taskReturned': {
      const task = taskRef();
      return [
        change('substatusId')
          ? t('tickets.activity.taskReturned', { task })
          : t('tickets.activity.taskReturnedSame', { task }),
      ];
    }
    // A task's title is kept as text: the task may be gone (design §3.7).
    case 'taskLinked':
    case 'taskUnlinked':
    case 'taskDeleted':
      return [
        t(`tickets.activity.${entry.action}`, { actor, task: taskRef() }),
      ];
    case 'taskStatusChanged': {
      const status = change('status');
      const label = (value: unknown) =>
        value === 'todo' || value === 'done' || value === 'cancelled'
          ? t(`tasks.status.${value}`)
          : t('tickets.activity.none');
      return [
        t('tickets.activity.taskStatusChanged', {
          actor,
          task: taskRef(),
          from: label(status?.from),
          to: label(status?.to),
        }),
      ];
    }
    // An approval's number, item and amount are kept as text on the ticket (approvals design §3.8).
    case 'approvalSubmitted':
    case 'approvalApproved':
    case 'approvalRejected':
    case 'approvalWithdrawn': {
      const value = (field: string) => change(field)?.to;
      const number = value('approvalNumber');
      const key = value('approvalItemKey');
      const name = value('approvalItemName');
      const item =
        typeof name === 'string' && name
          ? name
          : typeof key === 'string' && BUILT_IN_ITEM_KEYS.has(key)
            ? t(`approvals.items.${key}`)
            : typeof key === 'string'
              ? key
              : '—';
      const amount = value('amount');
      const detail =
        amount === null || amount === undefined || amount === ''
          ? item
          : t('tickets.activity.approvalDetailAmount', {
              item,
              amount: AMOUNT.format(Number(amount)),
            });
      const approver = value('approverName');
      const label =
        typeof number === 'number' || typeof number === 'string'
          ? t('approvals.numberLabel', { number })
          : '—';
      if (entry.action === 'approvalSubmitted' && typeof approver !== 'string')
        return [
          t('tickets.activity.approvalSubmittedNoApprover', {
            actor,
            number: label,
            detail,
          }),
        ];
      return [
        t(`tickets.activity.${entry.action}`, {
          actor,
          number: label,
          detail,
          approver,
        }),
      ];
    }
    case 'merged': {
      // The other ticket by number, where it was recorded: the one this went into, or the one that came into this.
      // Which side this is reads from the change: the source's names the other ticket, the target's itself as source.
      const merge = change('mergedIntoId');
      const number = change('otherNumber')?.to;
      if (typeof number !== 'number')
        return [t('mail.mergeActivity', { actor })];
      return [
        t(
          merge?.from === merge?.to
            ? 'mail.mergedFromActivity'
            : 'mail.mergedIntoActivity',
          { actor, number },
        ),
      ];
    }
    default:
      return [t('tickets.activity.fallback', { actor })];
  }
}
