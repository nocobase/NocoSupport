import type { Entry } from '../types.js';

/**
 * How long a run of changes may last to read as one, counted from its first: one made later starts a line of its own,
 * so a field changed all afternoon is not one ever-growing line.
 */
const MERGE_WITHIN_MS = 10 * 60_000;

/**
 * The changes a run of them may be told as one: what the field went from at the start and what it ended at. Status and
 * sub-status are the one field the ticket shows. An assignment rule's, an agent's or the assistant's change names who
 * made it in its own way, so it stays apart.
 */
const FIELD_OF: Readonly<Record<string, string>> = {
  statusChanged: 'status',
  substatusChanged: 'status',
  priorityChanged: 'priority',
  assigned: 'owner',
  tagsChanged: 'tags',
  participantsChanged: 'participants',
  serviceChanged: 'service',
};

/** Fields whose value is a set of ids: compared without regard to order. */
const SET_FIELDS = new Set(['tagIds', 'participantIds']);

type Change = NonNullable<Entry['changes']>[number];

/** A run of changes told as one: the entry it reads as, with the changes it was made of, oldest first. */
export type MergedEntry = Entry & { readonly merged?: readonly Entry[] };

/** Fields holding one value, whose run reads as each value in turn rather than only where it began and ended. */
const SINGLE = new Set(['status', 'priority', 'owner', 'service']);

function fieldOf(entry: Entry): string | null {
  if (entry.type !== 'activity' || !entry.action) return null;
  if (entry.actorType !== 'person') return null;
  if (entry.agentExecutionId || entry.viaAgent) return null;
  if (
    entry.changes?.some(
      (change) =>
        change.field === 'assignmentRuleId' ||
        change.field === 'assignmentRuleName',
    )
  )
    return null;
  return FIELD_OF[entry.action] ?? null;
}

const same = (field: string, a: unknown, b: unknown): boolean => {
  if (SET_FIELDS.has(field)) {
    const list = (value: unknown) =>
      Array.isArray(value) ? (value as unknown[]).map(String).sort() : [];
    return JSON.stringify(list(a)) === JSON.stringify(list(b));
  }
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
};

/** One run of changes as one entry: each field from where the first left it to where the last put it. */
function combine(run: readonly Entry[]): Entry {
  const last = run[run.length - 1];
  const fields: string[] = [];
  const from = new Map<string, unknown>();
  const to = new Map<string, unknown>();
  for (const entry of run)
    for (const change of entry.changes ?? []) {
      if (!from.has(change.field)) {
        fields.push(change.field);
        from.set(change.field, change.from);
      }
      to.set(change.field, change.to);
    }
  const changes: Change[] = fields.map((field) => ({
    field,
    from: from.get(field),
    to: to.get(field),
  }));
  // A status run told as a status change whenever any of it changed the status, as the ticket shows it.
  const action = run.some((entry) => entry.action === 'statusChanged')
    ? 'statusChanged'
    : last.action;
  return { ...last, action, changes, merged: run } as MergedEntry;
}

/** Whether the run, told as one, still adds or takes away anything: one that comes back to where it began stays apart. */
function changesAnything(entry: Entry): boolean {
  return (entry.changes ?? []).some(
    (change) =>
      change.field !== 'pausedReason' &&
      !same(change.field, change.from, change.to),
  );
}

/**
 * Tells a person's changes of one field, made one right after another, as one: adding two participants in a row reads
 * as adding both, and a status moved three times as each status in turn. Nothing else may come between them, and the
 * run lasts at most ten minutes from its first change: one made later starts a new line. Tags or participants that come back to where they began stay apart.
 */
export function mergeFieldChanges(given: readonly Entry[]): MergedEntry[] {
  const entries = foldMergeClosing(given);
  const result: MergedEntry[] = [];
  let run: Entry[] = [];
  const flush = () => {
    if (run.length > 1) {
      const merged = combine(run);
      const field = fieldOf(run[0]);
      if ((field && SINGLE.has(field)) || changesAnything(merged))
        result.push(merged);
      else result.push(...run);
    } else result.push(...run);
    run = [];
  };
  for (const entry of entries) {
    const field = fieldOf(entry);
    const previous = run[run.length - 1];
    if (
      field &&
      previous &&
      fieldOf(previous) === field &&
      previous.actorId === entry.actorId &&
      Date.parse(entry.at) - Date.parse(run[0].at) <= MERGE_WITHIN_MS
    ) {
      run.push(entry);
      continue;
    }
    flush();
    if (field) run = [entry];
    else result.push(entry);
  }
  flush();
  return result.flatMap(splitAddedAndRemoved);
}

/**
 * Merging a ticket into another closes it, which the lifecycle records as a change of status just before the merge's
 * own line. Read on its own it looks like someone closed the ticket by hand: it is left out, the merge's line saying
 * the ticket was closed. Only the change by the same person a moment before; a status changed by hand earlier stays.
 */
function foldMergeClosing(entries: readonly Entry[]): Entry[] {
  const result: Entry[] = [];
  for (const entry of entries) {
    const previous = result[result.length - 1];
    if (
      entry.action === 'merged' &&
      previous &&
      (previous.action === 'statusChanged' ||
        previous.action === 'substatusChanged') &&
      previous.actorId === entry.actorId &&
      Math.abs(Date.parse(entry.at) - Date.parse(previous.at)) <= 5_000
    )
      result.pop();
    result.push(entry);
  }
  return result;
}

/**
 * A change of tags or participants that both put some on and took some off, as two lines: what was added, then what
 * was removed, so each reads on its own rather than as one run-on sentence. The second carries its own key.
 */
function splitAddedAndRemoved(entry: MergedEntry): MergedEntry[] {
  if (entry.action !== 'tagsChanged' && entry.action !== 'participantsChanged')
    return [entry];
  const field = entry.action === 'tagsChanged' ? 'tagIds' : 'participantIds';
  const set = entry.changes?.find((change) => change.field === field);
  if (!set) return [entry];
  const ids = (value: unknown) =>
    Array.isArray(value)
      ? (value as unknown[]).filter(
          (id): id is string => typeof id === 'string',
        )
      : [];
  const before = ids(set.from);
  const after = ids(set.to);
  const added = after.filter((id) => !before.includes(id));
  const removed = before.filter((id) => !after.includes(id));
  if (!added.length || !removed.length) return [entry];
  const between = [...before, ...added];
  const only = (from: string[], to: string[]) =>
    entry.changes!.map((change) =>
      change.field === field ? { field, from, to } : change,
    );
  return [
    { ...entry, changes: only(before, between) },
    { ...entry, id: `${entry.id}:removed`, changes: only(between, after) },
  ];
}
