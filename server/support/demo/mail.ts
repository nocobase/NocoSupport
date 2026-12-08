// The demo's support mailbox and its mail: the mail that opened or joined the email tickets, and one mail for each way
// mail waits in pending mail, is processed or is set aside. Written as the mailbox's processing writes it
// (`server/providers/support-mail/service.ts`), so the pages, the claim and the reply behave as they do for real mail.
// The mailbox has no Mail account behind it: the service leaves a demo mailbox out of synchronization and records its
// sends without sending (see `isDemoMailbox`).

import { randomUUID } from 'node:crypto';

import type { MailMessage } from '@nocobase/app-plugin-mail';
import type { DatabaseConnection } from '@nocobase/db';

import {
  envelopeOf,
  mailDedupKey,
  mailSubject,
} from '../../providers/support-mail/contracts.js';
import type {
  DemoContent,
  DemoMail,
  DemoMailbox,
  DemoTicket,
  StaffKey,
} from './content/index.js';
import { type AckLanguage, completeAcks } from '../acknowledgements.js';
import { mailSearchText } from '../mail-search.js';
import { track } from './records.js';

type Row = Record<string, unknown>;

const HOUR = 3_600_000;
const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number'
      ? String(value)
      : '';

/** An email ticket's mail so far: the one that opened it and the latest, which a reply answers. */
export interface DemoThread {
  readonly first: MailMessage;
  last: MailMessage;
}

/** The demo mailbox, enabled and acknowledging new tickets; its account and identity are its own made-up ids. */
export async function createDemoMailbox(
  connection: DatabaseConnection,
  mailbox: DemoMailbox,
  serviceUserId: string,
  now: Date,
): Promise<Row> {
  const id = randomUUID();
  const row = {
    id,
    serviceUserId,
    accountId: `demo:${id}`,
    identityId: `demo:${id}`,
    address: mailbox.address,
    displayName: mailbox.displayName,
    enabled: true,
    serviceId: null,
    priority: 'normal',
    tagIds: [],
    ignoredSenders: [...mailbox.ignoredSenders],
    acknowledge: true,
    acks: { ...mailbox.acks },
    cursor: null,
    enabledAt: new Date(now.getTime() - 60 * 24 * HOUR),
    syncError: null,
    createdAt: now,
    updatedAt: now,
  };
  await connection.repository('supportMailboxes').createOne({ values: row });
  await track(connection, 'supportMailboxes', [id]);
  return row;
}

/** A mail as Mail hands it over, to the mailbox, from `from`. */
function message(
  mailbox: Row,
  input: {
    from: { name: string; address: string };
    cc?: readonly { name: string; address: string }[];
    subject: string;
    text?: string;
    preview?: string;
    at: Date;
    replyTo?: MailMessage[];
  },
): MailMessage {
  const id = randomUUID();
  const references = (input.replyTo ?? []).map((m) => str(m.internetMessageId));
  return {
    id,
    accountId: str(mailbox.accountId),
    providerMessageId: `demo-${id}`,
    internetMessageId: `<${id}@mail.demo.example>`,
    folderIds: ['inbox'],
    labelIds: [],
    from: input.from,
    to: [{ name: str(mailbox.displayName), address: str(mailbox.address) }],
    cc: [...(input.cc ?? [])],
    bcc: [],
    subject: input.subject,
    sentAt: input.at.toISOString(),
    receivedAt: input.at.toISOString(),
    read: false,
    starred: false,
    draft: false,
    hasAttachments: false,
    todo: false,
    replyTo: [],
    references,
    ...(references.length ? { inReplyTo: references.at(-1) } : {}),
    ...(input.text === undefined ? {} : { text: input.text }),
    preview: input.preview ?? input.text?.slice(0, 200) ?? '',
    attachments: [],
  };
}

async function recordMail(
  connection: DatabaseConnection,
  mailbox: Row,
  mail: MailMessage,
  values: Row,
): Promise<string> {
  const id = randomUUID();
  await connection.repository('supportMailMessages').createOne({
    values: {
      id,
      mailboxId: str(mailbox.id),
      dedupKey: mailDedupKey(mail),
      messageId: mail.id,
      internetMessageId: str(mail.internetMessageId).replace(/^<|>$/g, ''),
      state: 'pending',
      reason: null,
      snapshot: { message: mail, ready: mail.text !== undefined },
      searchText: mailSearchText(mail),
      ticketId: null,
      entryId: null,
      createdAt: new Date(str(mail.receivedAt)),
      ignoredAt: null,
      outcome: null,
      processedAt: null,
      processedById: null,
      // Mail that went into a ticket shows there whom it came from and was copied to.
      envelope: values.outcome ? envelopeOf(mail) : null,
      ...values,
    },
  });
  await track(connection, 'supportMailMessages', [id]);
  return id;
}

/**
 * The mail an email ticket came from: its description, from its contact, under its title, processed into it (by itself,
 * or by `claimedBy` from pending mail), with the thread replies go out on and the acknowledgement sent for it.
 */
export async function openedByMail(
  connection: DatabaseConnection,
  input: {
    mailbox: Row;
    ticket: DemoTicket;
    ticketId: string;
    number: number;
    contact: Row;
    entryId: string;
    at: Date;
    claimedById: string | null;
    /** The dataset's language: a customer's mail with none of its own is acknowledged in it. */
    language: AckLanguage;
  },
): Promise<DemoThread> {
  const { mailbox } = input;
  const mail = message(mailbox, {
    from: { name: str(input.contact.name), address: str(input.contact.email) },
    subject: input.ticket.title,
    text: input.ticket.description,
    at: input.at,
  });
  const rowId = await recordMail(connection, mailbox, mail, {
    state: 'processed',
    ticketId: input.ticketId,
    entryId: input.entryId,
    outcome: 'created',
    processedAt: input.at,
    processedById: input.claimedById,
  });
  const threadId = randomUUID();
  await connection.repository('supportMailThreads').createOne({
    values: {
      id: threadId,
      ticketId: input.ticketId,
      mailboxId: str(mailbox.id),
      subject: input.ticket.title,
      replyMessageId: mail.id,
    },
  });
  await track(connection, 'supportMailThreads', [threadId]);
  await recordSent(connection, {
    mailbox,
    ticketId: input.ticketId,
    entryId: null,
    key: `ack:${rowId}`,
    // Use the shipped acknowledgement in the customer's language, without a model.
    text: completeAcks('mail', mailbox.acks)[
      input.ticket.language ?? input.language
    ].replaceAll('{{number}}', String(input.number)),
    at: new Date(input.at.getTime() + 60_000),
    to: input.contact,
  });
  return { first: mail, last: mail };
}

/**
 * A ticket the web form opened, as the support mailbox opens one from it: its request, made a ticket by itself from the
 * known address or by hand by `decidedById`, the thread its replies go by with nothing to answer yet, and the form's
 * acknowledgement. The customer's replies answer that acknowledgement, which the thread starts from.
 */
export async function openedByForm(
  connection: DatabaseConnection,
  input: {
    mailbox: Row;
    ticket: DemoTicket;
    ticketId: string;
    number: number;
    contact: Row;
    at: Date;
    decidedById: string | null;
    /** The dataset's language, which its customers write the form in. */
    language: AckLanguage;
  },
): Promise<DemoThread> {
  const { mailbox, ticket } = input;
  const requestId = randomUUID();
  await connection.repository('supportFormRequests').createOne({
    values: {
      id: requestId,
      name: ticket.form?.name ?? str(input.contact.name),
      email: str(input.contact.email),
      company: ticket.form?.company ?? null,
      title: ticket.title,
      description: ticket.description,
      clientAddress: null,
      state: 'converted',
      ticketId: input.ticketId,
      decidedById: input.decidedById,
      decidedAt: input.at,
      createdAt: new Date(input.at.getTime() - 60_000),
    },
  });
  await track(connection, 'supportFormRequests', [requestId]);
  await connection.repository('supportMailThreads').createOne({
    values: {
      id: randomUUID(),
      ticketId: input.ticketId,
      mailboxId: str(mailbox.id),
      subject: ticket.title,
      // Nothing to answer yet: their first reply to our mail fills this in.
      replyMessageId: '',
    },
  });
  const ackAt = new Date(input.at.getTime() + 60_000);
  await recordSent(connection, {
    mailbox,
    ticketId: input.ticketId,
    entryId: null,
    key: `ack:form:${requestId}`,
    // The form's own acknowledgement, in the demo's own language, as its customers write.
    text: completeAcks('webForm', {})[input.language].replaceAll(
      '{{number}}',
      String(input.number),
    ),
    at: ackAt,
    to: input.contact,
  });
  // What the customer will answer: the acknowledgement, from the mailbox to them.
  const sent = message(mailbox, {
    from: { name: str(mailbox.displayName), address: str(mailbox.address) },
    subject: mailSubject(input.number, ticket.title),
    at: ackAt,
  });
  return { first: sent, last: sent };
}

/** A customer's reply by mail on an email ticket, added to it by itself. */
export async function addedByMail(
  connection: DatabaseConnection,
  input: {
    mailbox: Row;
    thread: DemoThread;
    ticketId: string;
    number: number;
    title: string;
    contact: Row;
    entryId: string;
    text: string;
    at: Date;
  },
): Promise<void> {
  const mail = message(input.mailbox, {
    from: { name: str(input.contact.name), address: str(input.contact.email) },
    subject: `Re: ${mailSubject(input.number, input.title)}`,
    text: input.text,
    at: input.at,
    replyTo: [input.thread.last],
  });
  await recordMail(connection, input.mailbox, mail, {
    state: 'processed',
    ticketId: input.ticketId,
    entryId: input.entryId,
    outcome: 'added',
    processedAt: input.at,
  });
  await connection.repository('supportMailThreads').updateMany({
    filter: { ticketId: input.ticketId, mailboxId: str(input.mailbox.id) },
    values: { replyMessageId: mail.id },
  });
  input.thread.last = mail;
}

/** A reply or acknowledgement the mailbox sent: recorded as accepted, since a demo mailbox sends nothing. */
export async function recordSent(
  connection: DatabaseConnection,
  input: {
    mailbox: Row;
    ticketId: string;
    entryId: string | null;
    key: string;
    text: string;
    at: Date;
    /** The contact it went to, which the ticket shows under the reply. */
    to: Row;
  },
): Promise<void> {
  const id = randomUUID();
  await connection.repository('supportMailDeliveries').createOne({
    values: {
      id,
      ticketId: input.ticketId,
      mailboxId: str(input.mailbox.id),
      entryId: input.entryId,
      operationKey: `demo:${input.key}`,
      submissionId: `demo:${id}`,
      providerMessageId: null,
      status: 'accepted',
      error: null,
      // Only whom it went to: nothing was submitted.
      compose: {
        to: [{ address: str(input.to.email), name: str(input.to.name) }],
        cc: [],
      },
      text: input.text,
      createdAt: input.at,
    },
  });
  await track(connection, 'supportMailDeliveries', [id]);
}

/** The mail beside the tickets', each left as processing would leave it. */
export async function importMails(
  connection: DatabaseConnection,
  input: {
    mailbox: Row;
    content: DemoContent;
    now: Date;
    tickets: ReadonlyMap<string, string>;
    threads: ReadonlyMap<string, DemoThread>;
    staff: ReadonlyMap<StaffKey, { userId: string }>;
  },
): Promise<void> {
  for (const mail of input.content.mails)
    await importMail(connection, input, mail);
}

async function importMail(
  connection: DatabaseConnection,
  input: Parameters<typeof importMails>[1],
  mail: DemoMail,
): Promise<void> {
  const at = new Date(input.now.getTime() - mail.receivedHoursAgo * HOUR);
  const answered = mail.answers ? input.tickets.get(mail.answers) : undefined;
  const ticket = answered
    ? await connection
        .repository('tickets')
        .findOne({ filter: { id: answered } })
    : undefined;
  const replyTo: MailMessage[] = [];
  if (mail.answers) {
    const thread = input.threads.get(mail.answers);
    if (thread) replyTo.push(thread.last);
  }
  if (mail.inReplyTo === 'elsewhere')
    replyTo.push({
      internetMessageId: `<${randomUUID()}@quotes.demo.example>`,
    } as MailMessage);
  else if (mail.inReplyTo) {
    const thread = input.threads.get(mail.inReplyTo.ticket);
    if (thread) replyTo.push(thread.first);
  }
  const subject = ticket
    ? `Re: ${mailSubject(Number(ticket.number), str(ticket.title))}`
    : (mail.subject ?? '');
  const sent = message(input.mailbox, {
    from: mail.from,
    cc: mail.cc,
    subject,
    text: mail.text,
    preview: mail.preview,
    at,
    replyTo,
  });
  const values: Row = (() => {
    switch (mail.case.kind) {
      case 'pending':
        return {
          state: 'pending',
          reason: mail.case.reason,
          // As processing leaves it: a reply to a ticket it may not go into names that ticket.
          ticketId:
            (mail.case.reason === 'MAIL_TICKET_CLOSED' ||
              mail.case.reason === 'MAIL_THREAD_FORBIDDEN') &&
            ticket
              ? str(ticket.id)
              : null,
        };
      case 'retry':
        return { state: 'retry', reason: mail.case.reason };
      case 'ignored':
        // Set aside by a person, it keeps why it waited: its sender was not a contact. The demo's supervisor did it.
        return {
          state: 'ignored',
          reason: 'MAIL_SENDER_UNKNOWN',
          ignoredAt: new Date(input.now.getTime() - mail.case.hoursAgo * HOUR),
          ignoredById: input.staff.get('supervisor')?.userId ?? null,
        };
      case 'filtered':
        return { state: 'ignored', reason: 'MAIL_FILTERED', ignoredAt: at };
      case 'blocked':
        return {
          state: 'ignored',
          reason: 'MAIL_SENDER_IGNORED',
          ignoredAt: at,
        };
    }
  })();
  await recordMail(connection, input.mailbox, sent, values);
}
