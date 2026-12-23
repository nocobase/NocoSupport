// What was last settled for a ticket elsewhere, a task done for it or an approval on it decided, as a draft reads it:
// the occasion of a reply nobody asked for. Both are the team's internal work, so the draft says what changed for the
// customer and nothing of how. It was a capability of its own (`followUp`, the skill `follow-up`) until a draft took
// it as one more thing to write from, with the notes, the investigation and the knowledge base it already reads.

import type { DatabaseConnection } from '@nocobase/db';

import { parseJson } from '../../support/ticket-rows.js';

const TASK_CHARACTERS = 6000;
const MOST_TASK_ENTRIES = 20;

/** What a draft was written on: a task done, or an approval decided. */
export type SettledRef =
  { readonly taskId: string } | { readonly approvalId: string };

/** The triggers of a draft nobody asked for: what was settled is its occasion. */
export const SETTLED_TRIGGERS = ['taskCompleted', 'approvalDecided'] as const;

const timeOf = (value: unknown): number =>
  value ? new Date(value as string | Date).getTime() : 0;

/**
 * What was last settled for the ticket, a task done or an approval decided, as the model reads it (`settled`, JSON);
 * null when neither is.
 */
export async function settledFor(
  connection: DatabaseConnection,
  ticketId: string,
): Promise<{ readonly settled: string; readonly ref: SettledRef } | null> {
  const [task, approval] = await Promise.all([
    connection.query
      .selectFrom('ticketTaskLinks')
      .innerJoin('tasks', 'tasks.id', 'ticketTaskLinks.taskId')
      .select([
        'tasks.id',
        'tasks.title',
        'tasks.description',
        'tasks.completedAt',
      ])
      .where('ticketTaskLinks.ticketId', '=', ticketId)
      .where('tasks.status', '=', 'done')
      .orderBy('tasks.completedAt', 'desc')
      .limit(1)
      .executeTakeFirst(),
    // An approval's decision is read from the entry the approvals plugin's hooks wrote on the ticket's timeline
    // (`server/support/approval-flow.ts`): the approval lives in the plugin, decided in its approval center.
    connection.query
      .selectFrom('ticketEntries')
      .select(['id', 'action', 'changes', 'at'])
      .where('ticketId', '=', ticketId)
      .where('action', 'in', ['approvalApproved', 'approvalRejected'])
      .orderBy('at', 'desc')
      .orderBy('id', 'desc')
      .limit(1)
      .executeTakeFirst(),
  ]);
  if (approval && (!task || timeOf(approval.at) > timeOf(task.completedAt))) {
    const changes =
      parseJson<readonly { field?: unknown; to?: unknown }[]>(
        approval.changes,
      ) ?? [];
    const value = (field: string): string | null => {
      const to = changes.find((change) => change.field === field)?.to;
      return typeof to === 'string' || typeof to === 'number'
        ? String(to)
        : null;
    };
    const amount = value('amount');
    const comment = value('comment');
    return {
      ref: { approvalId: value('approvalId') ?? String(approval.id) },
      settled: JSON.stringify({
        kind: 'approval',
        item: value('approvalItemName') ?? value('approvalItemKey'),
        decision:
          approval.action === 'approvalApproved' ? 'approved' : 'rejected',
        amount: amount === null ? null : Number(amount),
        comment: comment === null ? null : comment.slice(0, TASK_CHARACTERS),
      }),
    };
  }
  if (!task) return null;
  const taskId = String(task.id);
  const notes = await connection.query
    .selectFrom('taskEntries')
    .select('content')
    .where('taskId', '=', taskId)
    .where('content', 'is not', null)
    .orderBy('id', 'desc')
    .limit(MOST_TASK_ENTRIES)
    .execute();
  let room = TASK_CHARACTERS;
  const kept: string[] = [];
  for (const note of notes) {
    if (typeof note.content !== 'string' || room <= 0) continue;
    const text = note.content.slice(0, room);
    room -= text.length;
    kept.unshift(text);
  }
  return {
    ref: { taskId },
    settled: JSON.stringify({
      kind: 'task',
      title: task.title,
      description:
        typeof task.description === 'string'
          ? task.description.slice(0, TASK_CHARACTERS)
          : null,
      notes: kept,
    }),
  };
}
