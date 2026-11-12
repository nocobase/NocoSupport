import { ApiError } from '@nocobase/app-server/router';
import type { DatabaseConnection } from '@nocobase/db';

type Row = Record<string, unknown>;

const text = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';
const normal = (value: string): string => value.trim().toLowerCase();

/** Someone a ticket's mail reply goes to: an address, and the contact who has it when one does. */
export interface MailRecipient {
  readonly contactId: string | null;
  readonly name: string;
  readonly address: string;
}

/**
 * Who a ticket's mail replies go to and who they could also be copied to. Replies go to the ticket's contact. They are
 * copied, by default, to whom the customer's latest mail was copied to, as replying to all does (`fromLatestMail`);
 * once a person changes the Cc after that mail, to the addresses they chose, until the customer writes again. The Cc
 * is addresses, contact or not: copying someone never makes them a contact. `options` are the company's other contacts
 * and the other addresses the ticket's mail was copied to; any other address may be typed.
 */
export interface MailRecipients {
  /**
   * The mailbox the replies go from, and whether it is enabled: one turned off keeps what is written and sends it once
   * it is enabled again.
   */
  readonly mailbox: {
    readonly name: string;
    readonly address: string;
    readonly enabled: boolean;
  } | null;
  readonly to: MailRecipient | null;
  readonly cc: readonly MailRecipient[];
  readonly fromLatestMail: boolean;
  readonly options: readonly MailRecipient[];
}

function recipientError(reason: string): ApiError {
  return new ApiError({
    status: 'INVALID_ARGUMENT',
    domain: 'support',
    reason,
    message: reason,
  });
}

const parsed = (value: unknown): unknown =>
  typeof value === 'string' ? JSON.parse(value) : value;

/** Addresses as stored, in a mail's envelope or a person's choice; JSON may come back as text, by dialect. */
function addressList(value: unknown): { address: string; name: string }[] {
  const list = parsed(value) as { address?: unknown; name?: unknown }[] | null;
  return Array.isArray(list)
    ? list
        .map((item) => ({
          address: normal(text(item?.address)),
          name: text(item?.name).trim(),
        }))
        .filter((item) => item.address)
    : [];
}
const envelopeCc = (value: unknown) =>
  addressList((parsed(value) as { cc?: unknown } | null)?.cc);

const time = (value: unknown): number =>
  value instanceof Date
    ? value.getTime()
    : typeof value === 'string' || typeof value === 'number'
      ? new Date(value).getTime()
      : Number.NaN;

async function ownAddresses(connection: DatabaseConnection) {
  return new Set(
    (
      await connection
        .repository('supportMailboxes')
        .findMany({ select: (s) => s.fields('address') })
    ).map((row) => normal(text(row.address))),
  );
}

export async function readMailRecipients(
  connection: DatabaseConnection,
  ticketId: string,
): Promise<MailRecipients> {
  const ticket = await connection
    .repository('tickets')
    .findOne({ filter: { id: ticketId } });
  if (!ticket)
    return {
      mailbox: null,
      to: null,
      cc: [],
      fromLatestMail: false,
      options: [],
    };
  const asRecipient = (row: Row): MailRecipient => ({
    contactId: text(row.id),
    name: text(row.name),
    address: normal(text(row.email)),
  });
  // An address as a recipient: named as the contact who has it when exactly one does and still works there; otherwise
  // as the address itself, with the name it came with.
  const recipient = async (item: {
    address: string;
    name: string;
  }): Promise<MailRecipient> => {
    const matches = await connection.query
      .selectFrom('contacts')
      .selectAll()
      .where((eb) => eb(eb.fn.lower('email'), '=', item.address))
      .limit(2)
      .execute();
    const known = matches.length === 1 ? matches[0] : undefined;
    return known?.employed
      ? asRecipient(known)
      : {
          contactId: null,
          name: item.name,
          address: item.address,
        };
  };
  const contact = ticket.contactId
    ? await connection.repository('contacts').findOne({
        filter: { id: text(ticket.contactId), employed: true },
      })
    : undefined;
  const to = contact?.email ? asRecipient(contact) : null;
  // Addresses already accounted for: no one is listed twice, nor the ticket's contact or a support mailbox.
  const seen = new Set([
    ...(await ownAddresses(connection)),
    ...(to ? [to.address] : []),
  ]);
  const add = async (
    list: MailRecipient[],
    item: { address: string; name: string },
  ) => {
    if (seen.has(item.address)) return;
    seen.add(item.address);
    list.push(await recipient(item));
  };
  const messages = await connection.repository('supportMailMessages').findMany({
    filter: (f) =>
      f.and([
        f.string('ticketId').eq(ticketId),
        f.string('entryId').notEmpty(),
        // A support mailbox's own sent copy maps a reply to its ticket; it is no mail the customer sent.
        f.or([f.string('reason').empty(), f.string('reason').ne('MAIL_SENT')]),
      ]),
    select: (s) => s.fields('envelope', 'createdAt'),
    sort: (s) => [s.field('createdAt').asc()],
  });
  const latest = messages.at(-1);
  // The latest choice a person made, on whichever of the ticket's threads; they are all written together.
  const chosen = (
    await connection.repository('supportMailThreads').findMany({
      filter: { ticketId },
      select: (s) => s.fields('cc', 'ccEditedAt'),
    })
  )
    .map((row) => ({ at: time(row.ccEditedAt), cc: row.cc }))
    .filter((row) => !Number.isNaN(row.at))
    .sort((a, b) => b.at - a.at)[0];
  const fromLatestMail =
    Boolean(latest) && (!chosen || time(latest?.createdAt) > chosen.at);
  const cc: MailRecipient[] = [];
  for (const item of fromLatestMail
    ? envelopeCc(latest?.envelope)
    : addressList(chosen?.cc))
    await add(cc, item);
  const options: MailRecipient[] = [];
  const colleagues = ticket.companyId
    ? await connection.repository('contacts').findMany({
        filter: { companyId: text(ticket.companyId), employed: true },
        sort: (s) => [s.field('name').asc()],
      })
    : [];
  for (const row of colleagues)
    if (row.email)
      await add(options, {
        address: normal(text(row.email)),
        name: text(row.name),
      });
  // Whom the ticket's mail was copied to, in the order it came.
  for (const message of messages)
    for (const item of envelopeCc(message.envelope)) await add(options, item);
  // The first of its threads', as a reply is sent from (`recordReply`).
  const [thread] = await connection.repository('supportMailThreads').findMany({
    filter: { ticketId },
    select: (s) => s.fields('mailboxId'),
    sort: (s) => [s.field('id').asc()],
    limit: 1,
  });
  const box = thread
    ? await connection
        .repository('supportMailboxes')
        .findOne({ filter: { id: text(thread.mailboxId) } })
    : undefined;
  const mailbox = box
    ? {
        name: text(box.displayName) || text(box.address),
        address: text(box.address),
        enabled: Boolean(box.enabled),
      }
    : null;
  return { mailbox, to, cc, fromLatestMail, options };
}

/**
 * Sets whom the ticket's mail replies are copied to until the customer writes again: exactly these addresses, any of
 * them, in this order. The ticket's contact is sent the reply anyway and is left out; a support mailbox is refused.
 */
export async function setMailCc(
  connection: DatabaseConnection,
  ticketId: string,
  input: {
    readonly cc: readonly {
      readonly address: string;
      readonly name?: string;
    }[];
  },
): Promise<MailRecipients> {
  const own = await ownAddresses(connection);
  const current = await readMailRecipients(connection, ticketId);
  const names = new Map(
    [...current.cc, ...current.options].map((item) => [
      item.address,
      item.name,
    ]),
  );
  const cc: { address: string; name: string }[] = [];
  for (const item of input.cc) {
    const address = normal(item.address);
    if (own.has(address)) throw recipientError('MAIL_CC_INVALID');
    if (address === current.to?.address) continue;
    if (cc.some((other) => other.address === address)) continue;
    cc.push({ address, name: item.name?.trim() || names.get(address) || '' });
  }
  await connection.repository('supportMailThreads').updateMany({
    filter: { ticketId },
    values: { cc: JSON.stringify(cc), ccEditedAt: new Date() },
  });
  return readMailRecipients(connection, ticketId);
}

/** An address as sent, with the name it went out with or is known by. */
export interface SentAddress {
  readonly address: string;
  readonly name?: string;
}

/**
 * Whom each send went to and was copied to, as composed when it was submitted: nothing for one not yet composed, as a
 * send still waiting, or one recorded before sends kept it.
 */
export async function sentRecipients(
  connection: DatabaseConnection,
  rows: readonly Row[],
): Promise<
  Map<string, { to: readonly SentAddress[]; cc: readonly SentAddress[] }>
> {
  const composed = rows.flatMap((row) => {
    const compose = parsed(row.compose) as {
      to?: unknown;
      cc?: unknown;
    } | null;
    if (!compose) return [];
    const to = addressList(compose.to);
    return to.length
      ? [{ id: text(row.id), to, cc: addressList(compose.cc) }]
      : [];
  });
  const addresses = [
    ...new Set(
      composed
        .flatMap((item) => [...item.to, ...item.cc])
        .map((item) => item.address),
    ),
  ];
  const names = new Map<string, string[]>();
  if (addresses.length)
    for (const row of await connection.query
      .selectFrom('contacts')
      .select(['name', 'email'])
      .where((eb) => eb(eb.fn.lower('email'), 'in', addresses))
      .execute()) {
      const address = normal(text(row.email));
      names.set(address, [...(names.get(address) ?? []), text(row.name)]);
    }
  // The names the ticket's mail gave each address, as a send before names were kept had none.
  const mailed = new Map<string, string>();
  const ticketIds = [...new Set(rows.map((row) => text(row.ticketId)))].filter(
    Boolean,
  );
  for (const ticketId of ticketIds)
    for (const message of await connection
      .repository('supportMailMessages')
      .findMany({
        filter: (f) =>
          f.and([
            f.string('ticketId').eq(ticketId),
            f.string('entryId').notEmpty(),
          ]),
        select: (s) => s.fields('envelope'),
      })) {
      const envelope = parsed(message.envelope) as {
        from?: unknown;
        cc?: unknown;
      } | null;
      for (const item of [
        ...addressList(envelope?.from ? [envelope.from] : []),
        ...addressList(envelope?.cc),
      ])
        if (item.name && !mailed.has(item.address))
          mailed.set(item.address, item.name);
    }
  // The name it was sent with; else the contact's who has it, when exactly one does; else the name the mail gave it.
  const named = (item: { address: string; name: string }): SentAddress => {
    const known = names.get(item.address);
    const name =
      item.name ||
      (known?.length === 1 ? known[0] : '') ||
      mailed.get(item.address);
    return name ? { address: item.address, name } : { address: item.address };
  };
  return new Map(
    composed.map((item) => [
      item.id,
      { to: item.to.map(named), cc: item.cc.map(named) },
    ]),
  );
}
