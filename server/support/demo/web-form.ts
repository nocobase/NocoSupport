// The web form in the demo: open, answering from the demo mailbox, with what it brought in beside the tickets it became
// (those are opened with the other tickets, `openedByForm` in `mail.ts`).

import { randomUUID } from 'node:crypto';

import type { DatabaseConnection } from '@nocobase/db';

import { readSetting, saveSetting } from '../settings.js';
import type { DemoFormRequest, StaffKey } from './content/index.js';
import { track } from './records.js';

type Row = Record<string, unknown>;
const HOUR = 60 * 60 * 1000;

/**
 * Opens the web form on the demo mailbox, when the installation has not given it one: a form answering from a mailbox
 * is the administrator's and stays as it is, its demo tickets answered from the demo mailbox all the same. Saved as a
 * new version, so its history reads as any change does.
 */
export async function openDemoWebForm(
  connection: DatabaseConnection,
  mailbox: Row,
  actorId: string,
): Promise<void> {
  const current = await readSetting(connection, 'webForm');
  if (current.values.mailboxId) return;
  await saveSetting(
    connection,
    'webForm',
    {
      ...current.values,
      enabled: true,
      mailboxId: String(mailbox.id),
    },
    current.version,
    actorId,
  );
}

/** The web form's requests that are not tickets: waiting for a person, or set aside by one. */
export async function importFormRequests(
  connection: DatabaseConnection,
  input: {
    readonly requests: readonly DemoFormRequest[];
    readonly now: Date;
    readonly staff: ReadonlyMap<StaffKey, { readonly userId: string }>;
  },
): Promise<void> {
  for (const request of input.requests) {
    const createdAt = new Date(input.now.getTime() - request.hoursAgo * HOUR);
    const id = randomUUID();
    await connection.repository('supportFormRequests').createOne({
      values: {
        id,
        name: request.name,
        email: request.email,
        company: request.company ?? null,
        title: request.title,
        description: request.description,
        clientAddress: null,
        state: request.state,
        ticketId: null,
        decidedById:
          request.state === 'ignored' && request.decidedBy
            ? input.staff.get(request.decidedBy)!.userId
            : null,
        decidedAt:
          request.state === 'ignored'
            ? new Date(createdAt.getTime() + HOUR)
            : null,
        createdAt,
      },
    });
    await track(connection, 'supportFormRequests', [id]);
  }
}
