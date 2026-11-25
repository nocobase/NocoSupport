// A customer writing on a ticket, whichever way it reaches us: the entry, what it does to the ticket's state, and the
// SLA. On a paused ticket it resumes the ticket; on a finished one it reopens it within the reopen period and is refused
// after. Callers run it in their own transaction and read the reopen period before it, on a connection of their own.

import { ApiError } from '@nocobase/app-server/router';
import type { DatabaseConnection } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import { reopenUntil, TICKET_LIFECYCLE } from '../lifecycles/tickets.js';
import { slaOnCustomerMessage } from './sla.js';
import { slaPolicyOfRow, slaRecordOf, slaValues } from './ticket-rows.js';
import { appendEntry, updateTicketIf } from './tickets.js';

const DOMAIN = 'support';

export interface CustomerMessage {
  readonly ticketId: string;
  /** The ticket's reopen period in days, as `reopenWithinDays` answers it. */
  readonly reopenDays: number;
  /** Whom the state change is recorded for. */
  readonly actorId: string;
  /** The account the entry is written by; null when the customer has none, and it reads as the ticket's contact. */
  readonly authorId: string | null;
  readonly content: string | null;
  readonly fileIds?: readonly string[];
  /** Whose uploads `fileIds` are, when not the author's own (`TimelineEntryValues.filesUploadedById`). */
  readonly filesUploadedById?: string | null;
  /** Keeps a repeated request from firing the transitions twice. */
  readonly requestKey: string;
  readonly refusal: (message: string) => ApiError;
  readonly notFound: () => ApiError;
}

export async function recordCustomerMessage(
  transaction: DatabaseConnection,
  runtime: LifecycleRuntime,
  message: CustomerMessage,
): Promise<{ entryId: string }> {
  const { ticketId, reopenDays, actorId, requestKey } = message;
  const tickets = transaction.repository('tickets');
  let row = await tickets.findOne({ filter: { id: ticketId } });
  if (!row) throw message.notFound();
  // Merged into another, it goes on there: whoever writes is sent to that ticket, and this one is not reopened.
  if (row.mergedIntoId)
    throw message.refusal(
      'This ticket was merged into another: write on that one.',
    );
  const now = new Date();
  // Writing again is how a customer says the problem is not solved; past the period the ticket stays finished.
  const until = reopenUntil(row.completedAt, reopenDays);
  const reopens = row.status === 'done' && until !== null && now <= until;
  if (row.status === 'done' && !reopens)
    throw message.refusal('The ticket can no longer be replied to.');
  const entry = await appendEntry(transaction, {
    ticketId,
    at: now,
    type: 'customerMessage',
    actorType: 'customer',
    actorId: message.authorId,
    content: message.content,
    customerVisible: true,
    fileIds: message.fileIds,
    filesUploadedById: message.filesUploadedById,
  });
  if (row.status === 'paused') {
    await runtime.fire(TICKET_LIFECYCLE, ticketId, 'customerReplied', {
      actor: { id: actorId },
      requestId: `customerReplied:${requestKey}`,
      transaction,
    });
    row = (await tickets.findOne({ filter: { id: ticketId } }))!;
  }
  if (reopens) {
    await runtime.fire(TICKET_LIFECYCLE, ticketId, 'reopen', {
      actor: { id: actorId },
      requestId: `customerReopened:${requestKey}`,
      transaction,
    });
    row = (await tickets.findOne({ filter: { id: ticketId } }))!;
  }
  const changes = slaOnCustomerMessage(
    slaPolicyOfRow(row),
    slaRecordOf(row),
    now,
  );
  if (
    !(await updateTicketIf(
      transaction,
      ticketId,
      Number(row.lifecycleVersion),
      {
        ...(changes ? slaValues(changes) : {}),
        updatedAt: now,
      },
    ))
  )
    throw new ApiError({
      status: 'ABORTED',
      reason: 'RECORD_CHANGED',
      domain: DOMAIN,
      message: 'The ticket changed while the message was written.',
    });
  return { entryId: String(entry.id) };
}
