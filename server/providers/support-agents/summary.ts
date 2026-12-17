// A ticket's conversation as the agents read it: what was said, and what was settled for it elsewhere. A summary of it
// is written with the next step, in one answer (`next-step.ts`); this is the reading both rest on, and how to tell that
// a ticket is long enough for a summary to save anyone any reading.

import type { DatabaseConnection } from '@nocobase/db';

import { parseJson } from '../../support/ticket-rows.js';

const MOST_ENTRIES = 40;
/** Shorter than this, the ticket says it faster than a summary would. */
const WORTH_SUMMARIZING = 200;

export interface ConversationEntry {
  readonly id: unknown;
  /** When it happened on the timeline, which orders it; absent where only the id is known. */
  readonly at?: unknown;
  readonly type: unknown;
  readonly content: unknown;
  readonly action?: unknown;
  readonly changes?: unknown;
}

/**
 * What was settled for the ticket elsewhere, recorded on its timeline: a linked task done, cancelled or reopened, and an
 * approval submitted or decided. They move where it stands as much as what is said, so a summary reads them too and is
 * out of date after one.
 */
const SETTLED = [
  'merged',
  // Only a reopening is read of a status change (`isReopened`); the others are left out as they are read.
  'statusChanged',
  'taskStatusChanged',
  'approvalSubmitted',
  'approvalApproved',
  'approvalRejected',
  'approvalWithdrawn',
] as const;
/** Of a task's own notes, the last few, which say what was found and done. */
const MOST_TASK_NOTES = 3;
const TASK_CHARACTERS = 1500;

/**
 * What the customer wrote on the tickets merged into this one, as their own messages: their opening words (a form's,
 * the portal's, kept as the ticket's description, said where the ticket was created) and every message after. A merged
 * ticket keeps its conversation where it was written, so this is how the ticket it went into is read whole; its team's
 * notes and replies, and what its agents wrote, stay with it.
 */
async function mergedInMessages(
  connection: DatabaseConnection,
  ticketId: string,
): Promise<ConversationEntry[]> {
  const merged = await connection.query
    .selectFrom('tickets')
    .select(['id', 'description'])
    .where('mergedIntoId', '=', ticketId)
    .execute();
  if (!merged.length) return [];
  const rows = await connection.query
    .selectFrom('ticketEntries')
    .select(['id', 'ticketId', 'at', 'type', 'content', 'action', 'changes'])
    .where(
      'ticketId',
      'in',
      merged.map((row) => String(row.id)),
    )
    .where('deletedAt', 'is', null)
    .where((where) =>
      where.or([
        where('type', '=', 'customerMessage'),
        where.and([
          where('type', '=', 'activity'),
          where('action', '=', 'created'),
        ]),
      ]),
    )
    .execute();
  const descriptions = new Map(
    merged.map((row) => [String(row.id), row.description]),
  );
  return rows.flatMap((row): ConversationEntry[] => {
    if (row.type === 'customerMessage')
      return [
        {
          id: row.id,
          at: row.at,
          type: row.type,
          content: row.content,
          action: row.action,
          changes: row.changes,
        },
      ];
    const description = descriptions.get(String(row.ticketId));
    // A ticket from mail holds its first mail both as its description and as a message: read once.
    const said = rows.some(
      (other) =>
        other.ticketId === row.ticketId &&
        other.type === 'customerMessage' &&
        typeof other.content === 'string' &&
        typeof description === 'string' &&
        other.content.trim() === description.trim(),
    );
    return typeof description === 'string' && description.trim() && !said
      ? [
          {
            id: row.id,
            at: row.at,
            type: 'customerMessage',
            content: description,
          },
        ]
      : [];
  });
}

/** Oldest first, of entries from one ticket and those merged into it, keeping the latest `MOST_ENTRIES`. */
function latestFirst(
  own: readonly ConversationEntry[],
  merged: readonly ConversationEntry[],
): readonly ConversationEntry[] {
  return [...own, ...merged]
    .sort((a, b) => (laterThan(a, b) ? -1 : laterThan(b, a) ? 1 : 0))
    .slice(0, MOST_ENTRIES)
    .reverse();
}

/**
 * Whether one entry comes after another on the timeline, as the page orders it: by when it happened, then by id. Ids
 * follow the order entries were written, which is the same as long as each is written as it happens; an entry written
 * for an earlier moment (a story imported, a note recorded after the replies that followed it) sorts by its time.
 */
export function laterThan(a: ConversationEntry, b: ConversationEntry): boolean {
  const at = timeOf(a.at);
  const other = timeOf(b.at);
  if (at !== null && other !== null && at !== other) return at > other;
  return String(a.id) > String(b.id);
}

function timeOf(value: unknown): number | null {
  if (value instanceof Date) return value.getTime();
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

/** What is said on a ticket, oldest first, with the latest of it: a later entry makes a summary out of date. */
export async function conversationOf(
  connection: DatabaseConnection,
  ticketId: string,
  all = false,
): Promise<readonly ConversationEntry[]> {
  const rows = await connection.query
    .selectFrom('ticketEntries')
    .select(['id', 'at', 'type', 'content', 'action', 'changes'])
    .where('ticketId', '=', ticketId)
    // A deleted note says nothing any more.
    .where('deletedAt', 'is', null)
    .where((where) =>
      all
        ? where('ticketId', '=', ticketId)
        : where.or([
            where('type', 'in', ['customerMessage', 'reply', 'note']),
            where.and([
              where('type', '=', 'activity'),
              where('action', 'in', [...SETTLED]),
            ]),
          ]),
    )
    // In timeline order, as the page shows it: by when it happened, then as written.
    .orderBy('at', 'desc')
    .orderBy('id', 'desc')
    .limit(MOST_ENTRIES)
    .execute();
  return latestFirst(
    rows as unknown as readonly ConversationEntry[],
    await mergedInMessages(connection, ticketId),
  );
}

/**
 * What the customer and the team wrote to each other on a ticket, oldest first, with the latest of it: all an agent that
 * answers the customer is given. The team's notes and what was settled elsewhere are left out here, by the query, so no
 * rule has to keep them out of a reply.
 */
export async function exchangeOf(
  connection: DatabaseConnection,
  ticketId: string,
): Promise<readonly ConversationEntry[]> {
  const rows = await connection.query
    .selectFrom('ticketEntries')
    .select(['id', 'at', 'type', 'content', 'action', 'changes'])
    .where('ticketId', '=', ticketId)
    .where('deletedAt', 'is', null)
    .where('type', 'in', ['customerMessage', 'reply'])
    // In timeline order, as the page shows it: by when it happened, then as written.
    .orderBy('at', 'desc')
    .orderBy('id', 'desc')
    .limit(MOST_ENTRIES)
    .execute();
  // What the customer wrote on a ticket merged into this one is part of what they asked here.
  return latestFirst(
    rows as unknown as readonly ConversationEntry[],
    await mergedInMessages(connection, ticketId),
  );
}

/** Whether a ticket has enough on it for a summary to save anyone any reading. */
export function worthSummarizing(
  description: unknown,
  entries: readonly ConversationEntry[],
): boolean {
  const length = (value: unknown) =>
    typeof value === 'string' ? value.length : 0;
  return (
    entries.reduce((sum, entry) => sum + length(entry.content), 0) +
      length(description) >=
    WORTH_SUMMARIZING
  );
}

/**
 * The conversation as a model reads it, oldest first: what was said, and what was settled elsewhere as a sentence. The
 * newest matters most, so a long conversation loses its oldest past `room` characters.
 */
export async function conversationText(
  connection: DatabaseConnection,
  entries: readonly ConversationEntry[],
  room: number,
  observe?: (id: string, readCharacters?: number) => void,
): Promise<{ from: unknown; text: string }[]> {
  const kept: { from: unknown; text: string }[] = [];
  for (const entry of [...entries].reverse()) {
    if (room <= 0) break;
    const said =
      entry.type === 'activity'
        ? await settledText(connection, entry)
        : typeof entry.content === 'string'
          ? entry.content
          : null;
    if (!said) continue;
    const text = said.slice(0, room);
    room -= text.length;
    observe?.(
      String(entry.id),
      text.length < said.length ? text.length : undefined,
    );
    kept.unshift({
      from: entry.type === 'activity' ? 'settled' : entry.type,
      text,
    });
  }
  return kept;
}

type Change = { readonly field?: unknown; readonly to?: unknown };

/** A ticket that was done and is open again: what was done before did not settle it. */
export function isReopened(entry: ConversationEntry): boolean {
  if (entry.action !== 'statusChanged') return false;
  const status = (
    parseJson<readonly { field?: unknown; from?: unknown; to?: unknown }[]>(
      entry.changes,
    ) ?? []
  ).find((change) => change.field === 'status');
  return status?.from === 'done' && status.to !== 'done';
}

/**
 * A task or approval event as a sentence the model reads, with a done task's last notes and a decision's comment; a
 * merge, and a done ticket opened again. Null for what a model does not read, such as any other status change.
 */
export async function settledText(
  connection: DatabaseConnection,
  entry: ConversationEntry,
): Promise<string | null> {
  const changes: readonly Change[] =
    parseJson<readonly Change[]>(entry.changes) ?? [];
  const value = (field: string): string => {
    const to = changes.find((change) => change.field === field)?.to;
    return typeof to === 'string' || typeof to === 'number' ? String(to) : '';
  };
  if (entry.action === 'merged') {
    // A merge's change carries `from` too, which `Change` does not declare.
    const into: { readonly from?: unknown; readonly to?: unknown } | undefined =
      changes.find((change) => change.field === 'mergedIntoId');
    const other = value('otherNumber');
    // Written on both tickets: on the one that went on, the id it names is its own.
    return into?.from === into?.to
      ? `Ticket #${other} was merged into this ticket: what was said on it is now part of this one.`
      : `This ticket was merged into #${other}, where it goes on.`;
  }
  if (entry.action === 'statusChanged')
    return isReopened(entry)
      ? 'The ticket was done and was opened again: what was done before did not settle it.'
      : null;
  if (entry.action === 'taskStatusChanged') {
    const status = value('status');
    const title = value('taskTitle');
    if (status === 'todo') return `Linked task "${title}" was reopened.`;
    if (status !== 'done') return `Linked task "${title}" is now ${status}.`;
    const notes = await connection.query
      .selectFrom('taskEntries')
      .select('content')
      .where('taskId', '=', value('taskId'))
      .where('content', 'is not', null)
      .orderBy('id', 'desc')
      .limit(MOST_TASK_NOTES)
      .execute();
    const said = notes
      .map((note) => (typeof note.content === 'string' ? note.content : ''))
      .filter(Boolean)
      .reverse()
      .join('\n')
      .slice(-TASK_CHARACTERS);
    return said
      ? `Linked task "${title}" was done. Its last notes:\n${said}`
      : `Linked task "${title}" was done.`;
  }
  const item = value('approvalItemName') || value('approvalItemKey');
  const amount = value('amount');
  const what = `Approval for ${item}${amount ? ` (${amount})` : ''}`;
  if (entry.action === 'approvalSubmitted') return `${what} was submitted.`;
  if (entry.action === 'approvalWithdrawn') return `${what} was withdrawn.`;
  const decided = entry.action === 'approvalApproved' ? 'approved' : 'rejected';
  const approval = await connection.query
    .selectFrom('approvals')
    .select('decisionComment')
    .where('id', '=', value('approvalId'))
    .executeTakeFirst();
  const comment =
    typeof approval?.decisionComment === 'string'
      ? approval.decisionComment.slice(0, TASK_CHARACTERS)
      : '';
  return comment
    ? `${what} was ${decided}: ${comment}`
    : `${what} was ${decided}.`;
}
