import type { Application } from '@nocobase/app-server/application';
import { loggingToken } from '@nocobase/app-server/logging';
import { realtimeServiceToken } from '@nocobase/app-server/realtime';
import {
  databaseManagerToken,
  type RepositoryMutationEvent,
} from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';

import { isActiveUser } from '../routes/support/shared.js';

/** Which tickets changed; empty when a write did not say which, and every open view reads again. */
export interface TicketsChanged {
  readonly ids: readonly string[];
}
/** What came in through a channel changed: mail, or form requests. */
export interface IntakeChanged {
  readonly kind: 'mail' | 'forms';
}

// The client's names for these (client/pages/support/live.ts).
export const TICKETS_TOPIC = 'support:tickets';
export const INTAKE_TOPIC = 'support:intake';

const TICKET_ROWS = new Set([
  'ticketEntries',
  'ticketTags',
  'ticketParticipants',
]);
const INTAKE: Readonly<Record<string, IntakeChanged['kind']>> = {
  supportMailMessages: 'mail',
  supportFormRequests: 'forms',
};

/**
 * Tells the staff pages that tickets, or what waits in Channels, changed, so an open ticket, the lists and the counts
 * read again at once instead of on their next minute. Every Repository write to those tables is observed after it
 * commits, wherever it was made (a reply, mail coming in, a channel, an agent, a lifecycle change). An event carries
 * ids only, never what changed: the page reads it again through its own endpoint, which applies the reader's
 * permissions, so subscribing asks only that the reader is an active member of staff, never a customer account.
 * A write through raw queries is not seen; the pages' minute refresh still covers it.
 */
export default class SupportLiveProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-live';
  private release: (() => void)[] = [];

  override boot(): Promise<void> {
    if (!this.app.container.has(realtimeServiceToken)) return Promise.resolve();
    const realtime = this.app.container.resolve(realtimeServiceToken);
    const database = this.app.container.resolve(databaseManagerToken);
    const staff = async ({
      principal,
    }: {
      readonly principal?: { readonly userId: string };
    }) => Boolean(principal) && isActiveUser(database, principal!.userId);
    const tickets = realtime.defineTopic<TicketsChanged, 'public'>(
      TICKETS_TOPIC,
      { audience: 'public', authenticated: true, authorize: staff },
    );
    const intake = realtime.defineTopic<IntakeChanged, 'public'>(INTAKE_TOPIC, {
      audience: 'public',
      authenticated: true,
      authorize: staff,
    });
    const logger = this.app.container
      .resolve(loggingToken)
      .getLogger('support-live');
    const publish = (send: () => Promise<unknown>) => {
      send().catch((error: unknown) =>
        logger.warn(
          { error: error instanceof Error ? error.message : String(error) },
          'Announcing a support change failed; pages catch up on their next refresh.',
        ),
      );
    };
    const off = database.connection().onRepositoryMutation(
      {
        id: 'support-live',
        collections: ['tickets', ...TICKET_ROWS, ...Object.keys(INTAKE)],
        // A bulk write stays one statement: its count says enough to read everything again.
        keys: false,
        // For the ticket a ticket's row belongs to; nothing written is passed on.
        values: true,
      },
      {
        afterCommit: (events) => {
          const changed = changes(events);
          if (changed.tickets)
            publish(() => tickets.publish({ ids: [...changed.tickets!] }));
          for (const kind of changed.intake)
            publish(() => intake.publish({ kind }));
        },
      },
    );
    this.release = [off, () => tickets.close(), () => intake.close()];
    return Promise.resolve();
  }

  override shutdown(): Promise<void> {
    for (const release of this.release) release();
    this.release = [];
    return Promise.resolve();
  }
}

/** The tickets one transaction changed (an empty set: some, not known which) and the kinds of intake it touched. */
export function changes(events: readonly RepositoryMutationEvent[]): {
  tickets: Set<string> | null;
  intake: Set<IntakeChanged['kind']>;
} {
  let tickets: Set<string> | null = null;
  let unknown = false;
  const intake = new Set<IntakeChanged['kind']>();
  const ticket = (id: unknown) => {
    tickets ??= new Set();
    if (typeof id === 'string' && id) tickets.add(id);
    else unknown = true;
  };
  for (const event of events) {
    if (event.granularity !== 'rows') {
      if (event.collection === 'tickets' || TICKET_ROWS.has(event.collection))
        ticket(undefined);
      const kind = INTAKE[event.collection];
      if (kind) intake.add(kind);
      continue;
    }
    for (const change of event.changes) {
      if (change.collection === 'tickets') ticket(change.key.id);
      else if (TICKET_ROWS.has(change.collection))
        ticket(change.values?.ticketId ?? change.key.ticketId);
      const kind = INTAKE[change.collection];
      if (kind) intake.add(kind);
    }
  }
  if (unknown && tickets) (tickets as Set<string>).clear();
  return { tickets, intake };
}
