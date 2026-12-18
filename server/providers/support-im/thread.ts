import type { DatabaseConnection } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import { reopenUntil } from '../../lifecycles/tickets.js';
import { reopenWithinDays } from '../../support/tickets.js';
import { str } from './values.js';

/** Root selection and delivery must follow exactly the same merge chain. */
export async function threadTicket<T extends Record<string, unknown>>(
  ticketId: string,
  read: (id: string) => Promise<T | undefined>,
) {
  for (let hops = 0; hops <= 5; hops++) {
    const ticket = await read(ticketId);
    if (!ticket) return undefined;
    if (!ticket.mergedIntoId) return { ticketId, ticket };
    ticketId = str(ticket.mergedIntoId);
  }
  return undefined;
}

/** A direct chat continues on its original root while the final ticket is open or can reopen. */
export async function activeThreadRoot(
  connection: DatabaseConnection,
  lifecycle: () => LifecycleRuntime,
  platform: 'wechat' | 'whatsapp',
  input: { connectionId: string; chatId: string; messageId: string },
) {
  const thread = await connection.query
    .selectFrom('messagingThreads')
    .select(['subjectId', 'rootMessageId'])
    .where('platform', '=', platform)
    .where('connectionId', '=', input.connectionId)
    .where('chatId', '=', input.chatId)
    .where('subjectType', '=', 'ticket')
    .orderBy('createdAt', 'desc')
    .limit(1)
    .executeTakeFirst();
  if (!thread) return input.messageId;
  const current = await threadTicket(str(thread.subjectId), (id) =>
    connection.query
      .selectFrom('tickets')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst(),
  );
  if (!current) return input.messageId;
  const { ticket } = current;
  if (ticket.status !== 'done') return str(thread.rootMessageId);
  const until = reopenUntil(
    ticket.completedAt,
    await reopenWithinDays(lifecycle(), ticket),
  );
  return until !== null && new Date() <= until
    ? str(thread.rootMessageId)
    : input.messageId;
}
