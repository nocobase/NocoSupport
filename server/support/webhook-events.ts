// What a change to a ticket owes the webhooks of the API channel. Called in the transaction that writes the timeline, so
// a notice exists exactly when the change does; the delivery service sends it afterwards. A notice carries references
// and what the customer is told about the status, never the conversation: the receiver reads that back with its key,
// so revoking the key stops the content too, and the delivery log holds no customer text.

import { randomUUID } from 'node:crypto';

import type { DatabaseConnection } from '@nocobase/db';

import { customerStatus, type CustomerStatus } from './customer-status.js';
import { parseJson } from './ticket-rows.js';

type Row = Record<string, unknown>;

export const WEBHOOK_EVENTS = [
  'ticket.created',
  'ticket.statusChanged',
  'message.created',
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

/** A timeline entry as a change to a ticket reports it. */
export interface TicketFact {
  readonly ticketId: string;
  readonly at: Date;
  readonly type: string;
  readonly entryId?: string;
  readonly action?: string | null;
  readonly changes?:
    | readonly {
        readonly field: string;
        readonly from: unknown;
        readonly to: unknown;
      }[]
    | null;
  readonly customerVisible?: boolean;
}

const text = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

/** The event a fact could be; asks nothing of the database, so most timeline writes stop here. */
function eventOf(fact: TicketFact): WebhookEvent | null {
  if (fact.type === 'customerMessage' || fact.type === 'reply')
    return fact.customerVisible ? 'message.created' : null;
  if (fact.type !== 'activity') return null;
  if (fact.action === 'created') return 'ticket.created';
  const moved = fact.changes?.some(
    ({ field, from, to }) =>
      field === 'substatusId' || (field === 'mergedIntoId' && from !== to),
  );
  return moved ? 'ticket.statusChanged' : null;
}

/** What the customer is told before and after a change; null when the words stay the same. */
async function statusChange(
  connection: DatabaseConnection,
  fact: TicketFact,
): Promise<{ from: CustomerStatus | null; to: CustomerStatus } | null> {
  // A merged ticket reads closed whatever it was: the merge writes its sub-status outside any transition.
  if (fact.changes?.some(({ field }) => field === 'mergedIntoId'))
    return { from: null, to: 'closed' };
  const change = fact.changes?.find(({ field }) => field === 'substatusId');
  if (!change) return null;
  const rows = await connection.query
    .selectFrom('ticketSubstatuses')
    .select(['id', 'key', 'status'])
    .where('id', 'in', [text(change.from), text(change.to)])
    .execute();
  const words = (id: unknown) => {
    const row = rows.find((candidate) => text(candidate.id) === text(id));
    return row ? customerStatus(row.status, text(row.key)) : null;
  };
  const from = words(change.from);
  const to = words(change.to);
  return to && from !== to ? { from, to } : null;
}

/** Whether an access's stored subscription includes an event. */
export function subscribesTo(stored: unknown, event: string): boolean {
  const events = parseJson<unknown>(stored);
  return Array.isArray(events) && events.includes(event);
}

export async function emitTicketWebhooks(
  connection: DatabaseConnection,
  fact: TicketFact,
): Promise<void> {
  const event = eventOf(fact);
  if (!event) return;
  const ticket: Row | undefined = await connection.query
    .selectFrom('tickets')
    .select(['id', 'number', 'externalId', 'companyId', 'source'])
    .where('id', '=', fact.ticketId)
    .executeTakeFirst();
  if (ticket?.source !== 'api') return;
  const clients = await connection.query
    .selectFrom('supportApiClients')
    .select(['id', 'webhookEvents'])
    .where('companyId', '=', text(ticket.companyId))
    .where('revokedAt', 'is', null)
    .where('webhookEnabled', '=', true)
    .execute();
  const receivers = clients.filter((client) =>
    subscribesTo(client.webhookEvents, event),
  );
  if (!receivers.length) return;
  const status =
    event === 'ticket.statusChanged'
      ? await statusChange(connection, fact)
      : null;
  if (event === 'ticket.statusChanged' && !status) return;
  const merged = fact.changes?.find(({ field }) => field === 'mergedIntoId');
  for (const client of receivers) {
    const id = randomUUID();
    await connection.query
      .insertInto('supportWebhookDeliveries')
      .values({
        id,
        clientId: text(client.id),
        event,
        ticketId: fact.ticketId,
        payload: {
          id,
          type: event,
          occurredAt: fact.at.toISOString(),
          ticket: {
            id: fact.ticketId,
            number: Number(ticket.number),
            externalId: ticket.externalId ? text(ticket.externalId) : null,
          },
          ...(status ? { status } : {}),
          ...(merged ? { mergedIntoId: text(merged.to) } : {}),
          ...(event === 'message.created'
            ? {
                message: {
                  id: fact.entryId ?? null,
                  kind: fact.type === 'reply' ? 'support' : 'customer',
                },
              }
            : {}),
        },
        state: 'pending',
        attempts: 0,
        nextAttemptAt: new Date(),
        createdAt: new Date(),
      })
      .execute();
  }
}
