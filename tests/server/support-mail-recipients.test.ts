import { randomUUID } from 'node:crypto';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect, vi } from 'vitest';

import { createSupportTestServer } from '../helpers/support-test-server.js';
import { send, world } from '../helpers/support-mail-world.js';

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

test('reading and changing whom mail replies go to needs a session and the ticket', async ({
  testApp,
  request,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const username = `ordinary${randomUUID().slice(0, 8)}`;
  expect(
    (
      await send(admin, 'POST', '/users', {
        username,
        email: `${username}@example.test`,
        name: 'Ordinary',
        password: 'Support-test-123!',
        roleScopes: { app: [] },
      })
    ).status,
  ).toBe(201);
  const ordinary = await signIn(testApp, {
    username,
    password: 'Support-test-123!',
  });
  for (const [method, path, body] of [
    ['GET', '/tickets/missing/mailRecipients', undefined],
    ['PUT', '/tickets/missing/mailRecipients/cc', { cc: [] }],
  ] as const) {
    expect((await request(path, { method })).status).toBe(401);
    expect((await send(ordinary, method, path, body)).status).toBe(403);
  }
});

test("a reply is copied to whom the customer's latest mail was, or whom a person chose since, until they write again", async ({
  testApp,
}) => {
  const w = await world(testApp);
  const colleague = (
    await send(w.admin, 'POST', '/contacts', {
      companyId: w.company.id,
      name: 'Colleague',
      email: `colleague-${w.num}@example.test`,
      ownerId: w.admin.user.id,
    })
  ).body.data;
  const other = (
    await send(w.admin, 'POST', '/contacts', {
      companyId: w.company.id,
      name: 'Other',
      email: `other-${w.num}@example.test`,
      ownerId: w.admin.user.id,
    })
  ).body.data;
  const stranger = `stranger-${w.num}@example.test`;
  const first = w.message({
    cc: [
      { address: colleague.email },
      { address: stranger.toUpperCase(), name: 'Stranger' },
      { address: w.mailboxAddress },
    ],
  });
  await w.poll();
  const [link] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const ticketId = String(link!.ticketId);
  const path = `/tickets/${ticketId}/mailRecipients`;
  const reply = async (content: string) => {
    expect(
      (
        await send(w.admin, 'POST', `/tickets/${ticketId}/entries`, {
          type: 'reply',
          content,
        })
      ).status,
    ).toBe(201);
  };

  // By default, as replying to all: whom the mail was copied to, a contact or not, never the mailbox.
  const read = await send(w.admin, 'GET', path);
  expect(read.status).toBe(200);
  expect(read.body.data).toEqual({
    mailbox: {
      name: w.config.displayName,
      address: w.mailboxAddress,
      enabled: true,
    },
    to: {
      contactId: w.contact.id,
      name: w.contact.name,
      address: w.customerEmail,
    },
    cc: [
      { contactId: colleague.id, name: 'Colleague', address: colleague.email },
      { contactId: null, name: 'Stranger', address: stranger },
    ],
    fromLatestMail: true,
    options: [{ contactId: other.id, name: 'Other', address: other.email }],
  });
  await reply('First answer.');
  await vi.waitFor(() => expect(w.sent).toHaveLength(1));
  // Each with the name it is known by.
  expect(w.sent[0]!.to).toEqual([
    { address: w.customerEmail, name: w.contact.name },
  ]);
  expect(w.sent[0]!.cc).toEqual([
    { address: colleague.email, name: 'Colleague' },
    { address: stranger, name: 'Stranger' },
  ]);
  // The ticket shows whom that reply went to and was copied to, named as contacts where they are.
  const [delivery] = (
    await send(w.admin, 'GET', `/tickets/${ticketId}/mail`)
  ).body.data.deliveries.filter(
    (item: { entryId: string | null }) => item.entryId,
  );
  expect(delivery).toMatchObject({
    to: [{ address: w.customerEmail, name: w.contact.name }],
    cc: [
      { address: colleague.email, name: 'Colleague' },
      { address: stranger, name: 'Stranger' },
    ],
  });
  // A send recorded before names were kept is named from the ticket's mail.
  await w.database.repository('supportMailDeliveries').updateOne({
    filter: { id: String(delivery.id) },
    values: {
      compose: {
        to: [{ address: w.customerEmail }],
        cc: [{ address: colleague.email }, { address: stranger }],
      },
    },
  });
  expect(
    (
      await send(w.admin, 'GET', `/tickets/${ticketId}/mail`)
    ).body.data.deliveries.find(
      (item: { id: string }) => item.id === delivery.id,
    ),
  ).toMatchObject({
    to: [{ address: w.customerEmail, name: w.contact.name }],
    cc: [
      { address: colleague.email, name: 'Colleague' },
      { address: stranger, name: 'Stranger' },
    ],
  });
  // The mailbox's own copy of that reply, read back from its Sent folder, is no mail from the customer.
  await w.database.repository('supportMailMessages').createOne({
    values: {
      id: `sent-${w.num}`,
      mailboxId: w.mailbox.id,
      dedupKey: `sent-${w.num}`,
      messageId: `sent-${w.num}`,
      state: 'processed',
      reason: 'MAIL_SENT',
      snapshot: JSON.stringify({}),
      ticketId,
      entryId: String(delivery.entryId),
      createdAt: new Date(Date.now() + 60_000),
    },
  });
  expect((await send(w.admin, 'GET', path)).body.data).toMatchObject({
    cc: [{ address: colleague.email }, { address: stranger }],
    fromLatestMail: true,
  });

  // A support mailbox is refused, and what is no address.
  const refused = await send(w.admin, 'PUT', `${path}/cc`, {
    cc: [{ address: w.mailboxAddress }],
  });
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('MAIL_CC_INVALID');
  expect(
    (
      await send(w.admin, 'PUT', `${path}/cc`, {
        cc: [{ address: 'not an address' }],
      })
    ).status,
  ).toBe(400);

  // A person keeps the stranger and adds a partner no mail named: neither becomes a contact, and the ticket's contact,
  // sent the reply anyway, is not copied besides.
  const partner = `Partner-${w.num}@Example.test`;
  const changed = await send(w.admin, 'PUT', `${path}/cc`, {
    cc: [
      { address: stranger, name: 'Stranger' },
      { address: partner },
      { address: w.customerEmail },
    ],
  });
  expect(changed.status).toBe(200);
  expect(changed.body.data).toMatchObject({
    cc: [
      { contactId: null, name: 'Stranger', address: stranger },
      { contactId: null, name: '', address: partner.toLowerCase() },
    ],
    fromLatestMail: false,
  });
  expect(
    changed.body.data.options.map((item: { address: string }) => item.address),
  ).toEqual([colleague.email, other.email]);
  expect(await w.rows('contacts', { email: stranger })).toEqual([]);
  expect(await w.rows('contacts', { email: partner.toLowerCase() })).toEqual(
    [],
  );
  await reply('Second answer.');
  await vi.waitFor(() => expect(w.sent).toHaveLength(2));
  expect(w.sent[1]!.cc).toEqual([
    { address: stranger, name: 'Stranger' },
    { address: partner.toLowerCase() },
  ]);

  // The customer writes again, copying someone else: the replies are copied as that mail was.
  w.message({
    inReplyTo: first.message.internetMessageId,
    references: [first.message.internetMessageId!],
    subject: 'Re: Help with login',
    cc: [{ address: other.email }],
    text: 'Still broken.',
  });
  await w.poll();
  // Its two mails and the copy of the first answer.
  expect(
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id, ticketId }),
  ).toHaveLength(3);
  expect((await send(w.admin, 'GET', path)).body.data).toMatchObject({
    cc: [{ contactId: other.id, name: 'Other', address: other.email }],
    fromLatestMail: true,
  });
  await reply('Third answer.');
  await vi.waitFor(() => expect(w.sent).toHaveLength(3));
  expect(w.sent[2]!.cc).toEqual([{ address: other.email, name: 'Other' }]);

  // Taking everyone off leaves no Cc.
  expect(
    (await send(w.admin, 'PUT', `${path}/cc`, { cc: [] })).body.data.cc,
  ).toEqual([]);
});

test('a ticket whose mailbox is turned off takes no reply, only notes, and says so', async ({
  testApp,
}) => {
  const w = await world(testApp);
  w.message();
  await w.poll();
  const [link] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const ticketId = String(link!.ticketId);
  expect(
    (
      await send(w.admin, 'PUT', `/supportMailboxes/${w.mailbox.id}`, {
        ...w.config,
        enabled: false,
      })
    ).status,
  ).toBe(200);
  expect(
    (await send(w.admin, 'GET', `/tickets/${ticketId}/mailRecipients`)).body
      .data.mailbox,
  ).toEqual({
    name: w.config.displayName,
    address: w.mailboxAddress,
    enabled: false,
  });
  const refused = await send(w.admin, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: 'Fixed now.',
  });
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('MAILBOX_DISABLED');
  // Nothing was written, nor waits to be sent once it is on again.
  expect(
    (await w.rows('ticketEntries', { ticketId })).filter(
      (entry) => entry.type === 'reply',
    ),
  ).toEqual([]);
  expect(
    (await w.rows('supportMailDeliveries', { ticketId })).filter(
      (row) => row.entryId,
    ),
  ).toEqual([]);
  expect(
    (
      await send(w.admin, 'POST', `/tickets/${ticketId}/entries`, {
        type: 'note',
        content: 'Mailbox is off; called them instead.',
      })
    ).status,
  ).toBe(201);
});
