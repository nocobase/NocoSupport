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
  'taskStatusChanged',
  'approvalSubmitted',
  'approvalApproved',
  'approvalRejected',
  'approvalWithdrawn',
] as const;
/** Of a task's own notes, the last few, which say what was found and done. */
const MOST_TASK_NOTES = 3;
const TASK_CHARACTERS = 1500;

/** What is said on a ticket, oldest first, with the latest of it: a later entry makes a summary out of date. */
export async function conversationOf(
  connection: DatabaseConnection,
  ticketId: string,
  all = false,
): Promise<readonly ConversationEntry[]> {
  const rows = await connection.query
    .selectFrom('ticketEntries')
    .select(['id', 'type', 'content', 'action', 'changes'])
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
    .orderBy('id', 'desc')
    .limit(MOST_ENTRIES)
    .execute();
  return rows.reverse() as unknown as readonly ConversationEntry[];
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
    .select(['id', 'type', 'content', 'action', 'changes'])
    .where('ticketId', '=', ticketId)
    .where('type', 'in', ['customerMessage', 'reply'])
    .orderBy('id', 'desc')
    .limit(MOST_ENTRIES)
    .execute();
  return rows.reverse() as unknown as readonly ConversationEntry[];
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

/** A task or approval event as a sentence the model reads, with a done task's last notes and a decision's comment. */
async function settledText(
  connection: DatabaseConnection,
  entry: ConversationEntry,
): Promise<string | null> {
  const changes: readonly Change[] =
    parseJson<readonly Change[]>(entry.changes) ?? [];
  const value = (field: string): string => {
    const to = changes.find((change) => change.field === field)?.to;
    return typeof to === 'string' || typeof to === 'number' ? String(to) : '';
  };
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
