import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import {
  apiDocsToken,
  findApiDocumentSchemaProblems,
  findUndeclaredApiRoutes,
} from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect, vi } from 'vitest';

import { mailSubject } from '../../server/providers/support-mail/contracts.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';
import { send, world, type Session } from '../helpers/support-mail-world.js';

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

type Request = (path: string, init?: RequestInit) => Promise<Response>;

const submit = async (request: Request, body: Record<string, unknown>) => {
  const response = await request('/publicForm/requests', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
    },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as any };
};

const asking = (email: string, overrides: Record<string, unknown> = {}) => ({
  name: 'Sam Asker',
  email,
  company: 'Acme',
  title: `The printer is down ${randomUUID().slice(0, 6)}`,
  description: 'It says paper jam.',
  ...overrides,
});

async function openForm(
  admin: Session,
  mailboxId: string,
  more: Record<string, unknown> = {},
) {
  const current = await send(admin, 'GET', '/supportSettings/webForm');
  const saved = await send(admin, 'PUT', '/supportSettings/webForm', {
    version: current.body.data.version,
    values: { enabled: true, mailboxId, ...more },
  });
  expect(saved.status).toBe(200);
}

async function person(
  testApp: Parameters<typeof signIn>[0],
  admin: Session,
  sets: string[],
) {
  const username = `form${randomUUID().slice(0, 8)}`;
  const password = 'Support-test-123!';
  const created = await send(admin, 'POST', '/users', {
    username,
    email: `${username}@example.test`,
    name: username,
    password,
    roleScopes: { app: sets },
  });
  expect(created.status).toBe(201);
  return signIn(testApp, { username, password });
}

const pending = async (admin: Session) =>
  (await send(admin, 'GET', '/formRequests?page=1&pageSize=100')).body
    .data as Record<string, any>[];
/** Sends `body` through the form as its contact, and makes it a ticket as a person at support does. */
const convertedFor = async (
  w: Awaited<ReturnType<typeof world>>,
  request: Request,
  body: ReturnType<typeof asking>,
) => {
  await submit(request, body);
  const waiting = (await pending(w.admin)).find(
    ({ title }) => title === body.title,
  )!;
  const id = waiting.id as string;
  const done = await send(w.admin, 'POST', `/formRequests/${id}/convert`, {
    contactId: w.contact.id,
  });
  expect(done.status).toBe(200);
  return { id, ticketId: done.body.data.ticketId as string };
};

test('the form is closed until it has a mailbox, and only its managers open it', async ({
  testApp,
  request,
}) => {
  const { application } = testApp;
  expect(findUndeclaredApiRoutes(application)).toEqual([]);
  expect(
    findApiDocumentSchemaProblems(
      await application.container.resolve(apiDocsToken).getDocument(),
    ),
  ).toEqual([]);
  const w = await world(testApp);

  // Public, but says nothing while it is closed.
  const closed = await request('/publicForm');
  expect(closed.status).toBe(200);
  expect(await closed.json()).toEqual({ data: { open: false } });
  const refused = await submit(request as Request, asking('a@example.test'));
  expect(refused.status).toBe(404);
  expect(refused.body.error.reason).toBe('FORM_CLOSED');

  const noMailbox = await send(w.admin, 'PUT', '/supportSettings/webForm', {
    version: 0,
    values: { enabled: true, mailboxId: null },
  });
  expect(noMailbox.status).toBe(400);
  expect(noMailbox.body.error.reason).toBe('WEB_FORM_MAILBOX_REQUIRED');

  // Everything behind the public pair needs an account and the right to it.
  for (const path of [
    '/formRequests',
    '/formRequests/channel',
    '/formRequests/x',
    '/supportWebForm/mailboxes',
    '/supportSettings/webForm',
  ])
    expect((await request(path)).status).toBe(401);
  const agent = await person(testApp, w.admin, ['support-agent']);
  expect((await send(agent, 'GET', '/supportSettings/webForm')).status).toBe(
    403,
  );
  expect((await send(agent, 'GET', '/formRequests')).status).toBe(200);
  // Whether the form is on, for the sidebar, to whoever reads its requests without its settings.
  expect((await send(agent, 'GET', '/formRequests/channel')).body).toEqual({
    data: { enabled: false },
  });
  const nobody = await person(testApp, w.admin, []);
  expect((await send(nobody, 'GET', '/formRequests')).status).toBe(403);
  expect((await send(nobody, 'GET', '/formRequests/channel')).status).toBe(403);

  const mailboxes = await send(w.admin, 'GET', '/supportWebForm/mailboxes');
  expect(mailboxes.body.data.map((m: { id: string }) => m.id)).toContain(
    w.mailbox.id,
  );
  await openForm(w.admin, w.mailbox.id as string);
  expect(await (await request('/publicForm')).json()).toEqual({
    data: { open: true },
  });
  expect((await send(agent, 'GET', '/formRequests/channel')).body).toEqual({
    data: { enabled: true },
  });

  // A mailbox turned off closes it again rather than taking requests nobody could answer.
  const off = await send(w.admin, 'PUT', `/supportMailboxes/${w.mailbox.id}`, {
    ...w.config,
    enabled: false,
  });
  expect(off.status).toBe(200);
  expect(await (await request('/publicForm')).json()).toEqual({
    data: { open: false },
  });
});

test('every request waits for a person, a known contact’s address too, and the answer does not say which it is', async ({
  testApp,
  request,
  connection,
}) => {
  const w = await world(testApp);
  await openForm(w.admin, w.mailbox.id as string);
  const tickets = async () =>
    (await connection.query.selectFrom('tickets').select('id').execute())
      .length;
  const before = await tickets();
  const sent = w.sent.length;

  const known = await submit(request as Request, asking(w.customerEmail));
  const unknown = await submit(
    request as Request,
    asking('nobody@example.test'),
  );
  expect(known).toEqual(unknown);
  expect(known.status).toBe(202);
  // Anyone can type a customer's address: both wait, the contact's with them proposed.
  const waiting = await pending(w.admin);
  expect(waiting.map(({ email }) => email)).toEqual(
    expect.arrayContaining(['nobody@example.test', w.customerEmail]),
  );
  const theirs = waiting.find(({ email }) => email === w.customerEmail)!;
  expect(
    (await send(w.admin, 'GET', `/formRequests/${theirs.id as string}`)).body
      .data.match,
  ).toMatchObject({ contact: { id: w.contact.id } });
  // Set aside and taken back, it waits again.
  const path = `/formRequests/${theirs.id as string}`;
  expect((await send(w.admin, 'POST', `${path}/ignore`, {})).status).toBe(200);
  const restored = await send(w.admin, 'POST', `${path}/restore`, {});
  expect(restored.body.data).toEqual({ id: theirs.id, state: 'pending' });
  // Longer than work left for after the answer would take to start.
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(await tickets()).toBe(before);
  expect(w.sent.length).toBe(sent);
  expect((await pending(w.admin)).map(({ id }) => id)).toContain(theirs.id);

  // A bot that fills in the hidden field is told the same and kept nowhere.
  const bot = await submit(
    request as Request,
    asking('bot@example.test', { website: 'https://spam.example' }),
  );
  expect(bot).toEqual(known);
  expect((await pending(w.admin)).map(({ email }) => email)).not.toContain(
    'bot@example.test',
  );

  // Sending twice by accident leaves one.
  const twice = asking('twice@example.test');
  await submit(request as Request, twice);
  await submit(request as Request, twice);
  expect(
    (await pending(w.admin)).filter(
      ({ email }) => email === 'twice@example.test',
    ),
  ).toHaveLength(1);

  // What does not fit the form is refused.
  for (const bad of [
    asking('not-an-address'),
    asking('a@example.test', { title: '' }),
    asking('a@example.test', { company: ' ' }),
    // Held by characters, in any language: 6000 in what is asked, 160 in its subject, 100 in a name.
    asking('a@example.test', { description: 'x'.repeat(6001) }),
    asking('a@example.test', { description: '字'.repeat(6001) }),
    asking('a@example.test', { title: '字'.repeat(161) }),
    asking('a@example.test', { company: '字'.repeat(101) }),
    asking('a@example.test', { extra: 'field' }),
  ])
    expect((await submit(request as Request, bad)).status).toBe(400);
});

test('how much comes in is bounded', async ({
  testApp,
  request,
  connection,
}) => {
  const w = await world(testApp);
  await openForm(w.admin, w.mailbox.id as string);
  // One address repeating itself stops being kept, without saying so.
  for (let i = 0; i < 6; i++)
    expect(
      (await submit(request as Request, asking('many@example.test'))).status,
    ).toBe(202);
  expect(
    (await pending(w.admin)).filter(
      ({ email }) => email === 'many@example.test',
    ),
  ).toHaveLength(5);

  // The form as a whole stops taking any at its hourly limit.
  const now = new Date();
  await connection.query
    .insertInto('supportFormRequests')
    .values(
      Array.from({ length: 200 }, (_, i) => ({
        id: randomUUID(),
        name: 'x',
        email: `flood${i}@example.test`,
        title: 'x',
        description: 'x',
        state: 'ignored',
        createdAt: now,
      })),
    )
    .execute();
  const limited = await submit(request as Request, asking('late@example.test'));
  expect(limited.status).toBe(429);
  expect(limited.body.error.reason).toBe('FORM_RATE_LIMITED');
  // The limit counts across the whole table, which the other tests here share.
  await connection.query
    .deleteFrom('supportFormRequests')
    .where('state', '=', 'ignored')
    .execute();
});

test('a known contact’s request made a ticket is answered by email, and the customer’s answer finds it', async ({
  testApp,
  request,
  connection,
}) => {
  // The mailbox acknowledges mail; the form has an acknowledgement of its own.
  const w = await world(testApp, { ack: true });
  await openForm(w.admin, w.mailbox.id as string, {
    acknowledge: true,
    acks: { 'en-US': 'Form ticket #{{number}}' },
  });
  const body = asking(w.customerEmail);
  const sentBefore = w.sent.length;
  const { id, ticketId } = await convertedFor(w, request as Request, body);
  await vi.waitFor(() => expect(w.sent.length).toBe(sentBefore + 1));
  const ticket = (await send(w.admin, 'GET', `/tickets/${ticketId}`)).body.data;
  expect(ticket).toMatchObject({
    title: body.title,
    source: 'form',
    hasMailThread: true,
    contact: { id: w.contact.id },
    // What the form said, as the person wrote it, shown over the description.
    form: { name: body.name, email: body.email, company: body.company },
  });
  // The acknowledgement is the first mail anyone gets: the form's, not the mailbox's.
  expect(w.sent.length).toBe(sentBefore + 1);
  expect(w.sent.at(-1)?.subject).toBe(mailSubject(ticket.number, body.title));
  expect(w.sent.at(-1)?.text).toMatch(
    new RegExp(`^Form ticket #${ticket.number}`, 'u'),
  );

  const entries = async () =>
    (await send(w.admin, 'GET', `/tickets/${ticketId}/entries`)).body
      .data as Record<string, any>[];
  expect(ticket.description).toBe('It says paper jam.');
  // The timeline names who made it a ticket as its creator.
  expect(
    (await entries()).find((entry) => entry.action === 'created'),
  ).toMatchObject({ actorType: 'person', actorId: w.admin.user.id });
  // What they wrote is the ticket's description, not said a second time.
  expect(
    (await entries()).some((entry) => entry.type === 'customerMessage'),
  ).toBe(false);

  // A reply goes by email to whoever asked.
  const reply = await send(w.admin, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: 'Please open tray two.',
  });
  expect(reply.status).toBe(201);
  // Sent after the answer.
  await vi.waitFor(() =>
    expect(w.sent.at(-1)).toMatchObject({
      to: [expect.objectContaining({ address: w.customerEmail })],
    }),
  );

  // Their answer finds the ticket by the number in the subject, though no mail of theirs started it.
  w.message({
    subject: `Re: ${mailSubject(ticket.number, body.title)}`,
    text: 'Tray two fixed it.',
  });
  await w.poll();
  expect(
    (await entries()).some((entry) =>
      String(entry.content).includes('Tray two fixed it.'),
    ),
  ).toBe(true);
  const thread = await connection.query
    .selectFrom('supportMailThreads')
    .select('replyMessageId')
    .where('ticketId', '=', ticketId)
    .executeTakeFirstOrThrow();
  expect(thread.replyMessageId).not.toBe('');

  // It is dealt with: not waiting, and not done twice.
  expect((await pending(w.admin)).map((row) => row.id)).not.toContain(id);
  const again = await send(w.admin, 'POST', `/formRequests/${id}/convert`, {
    contactId: w.contact.id,
  });
  expect(again.status).toBe(404);
  expect(again.body.error.reason).toBe('FORM_REQUEST_NOT_FOUND');
});

test('with the form’s acknowledgement off nobody is sent one, whatever the mailbox sends for mail', async ({
  testApp,
  request,
}) => {
  const w = await world(testApp, { ack: true });
  await openForm(w.admin, w.mailbox.id as string, { acknowledge: false });
  const body = asking(w.customerEmail);
  const sentBefore = w.sent.length;
  await convertedFor(w, request as Request, body);
  expect(w.sent.length).toBe(sentBefore);
});

test('a new contact can be made for an unknown address, or the request set aside with nobody told', async ({
  testApp,
  request,
}) => {
  const w = await world(testApp);
  await openForm(w.admin, w.mailbox.id as string);
  const email = `new-${randomUUID().slice(0, 6)}@example.test`;
  const first = asking(email);
  await submit(request as Request, first);
  const { id } = (await pending(w.admin)).find(
    ({ title }) => title === first.title,
  )!;
  expect(
    (await send(w.admin, 'GET', `/formRequests/${id as string}`)).body.data
      .match,
  ).toBeNull();
  // Replies go to the contact's address, so a contact with another one is refused.
  const wrong = await send(
    w.admin,
    'POST',
    `/formRequests/${id as string}/convert`,
    { contactId: w.contact.id },
  );
  expect(wrong.status).toBe(400);
  expect(wrong.body.error.reason).toBe('MAIL_CONTACT_INVALID');
  const done = await send(
    w.admin,
    'POST',
    `/formRequests/${id as string}/convert`,
    {
      companyId: w.company.id,
      name: 'Sam Asker',
      phone: '+86 138 0000 0000',
      jobTitle: 'Plant IT',
    },
  );
  expect(done.status).toBe(200);
  const ticket = (
    await send(w.admin, 'GET', `/tickets/${done.body.data.ticketId as string}`)
  ).body.data;
  expect(ticket).toMatchObject({
    company: { id: w.company.id },
    contact: { name: 'Sam Asker' },
  });
  // Made by a person: the timeline names them as its creator.
  expect(
    (
      (
        await send(
          w.admin,
          'GET',
          `/tickets/${done.body.data.ticketId as string}/entries`,
        )
      ).body.data as Record<string, any>[]
    ).find((entry) => entry.action === 'created'),
  ).toMatchObject({ actorType: 'person', actorId: w.admin.user.id });
  // The new contact has the phone and job title given with it, as claiming mail gives them.
  const made = (
    await send(w.admin, 'GET', `/contacts/${ticket.contact.id as string}`)
  ).body.data;
  expect(made).toMatchObject({
    email,
    phone: '+86 138 0000 0000',
    jobTitle: 'Plant IT',
  });

  const second = asking('spam@example.test');
  await submit(request as Request, second);
  const spam = (await pending(w.admin)).find(
    ({ title }) => title === second.title,
  )!;
  const sent = w.sent.length;
  const ignored = await send(
    w.admin,
    'POST',
    `/formRequests/${spam.id as string}/ignore`,
    {},
  );
  expect(ignored.status).toBe(200);
  expect(w.sent.length).toBe(sent);
  expect((await pending(w.admin)).map((row) => row.id)).not.toContain(spam.id);

  // Decided requests are listed in their own views, the latest decided first, with who decided and the ticket made.
  const list = async (query: string) =>
    (await send(w.admin, 'GET', `/formRequests?${query}`)).body.data as Record<
      string,
      any
    >[];
  const ignoredList = await list('view=ignored');
  expect(ignoredList[0]).toMatchObject({
    id: spam.id,
    state: 'ignored',
    decidedBy: { id: w.admin.user.id },
    ticket: null,
  });
  expect(ignoredList[0].decidedAt).toBeTruthy();
  const converted = await list('view=converted');
  expect(converted.length).toBeGreaterThan(0);
  expect(converted[0]).toMatchObject({
    state: 'converted',
    ticket: { title: expect.any(String), number: expect.any(Number) },
  });
  // Words of the subject, name, address or company, in any case.
  expect(
    (await list('view=ignored&q=SPAM@EXAMPLE')).map((row) => row.id),
  ).toEqual([spam.id]);
  expect(await list('view=ignored&q=nothing-like-this')).toEqual([]);

  // Taken back, it waits once more.
  const restored = await send(
    w.admin,
    'POST',
    `/formRequests/${spam.id as string}/restore`,
    {},
  );
  expect(restored.status).toBe(200);
  expect(restored.body.data).toEqual({
    id: spam.id,
    state: 'pending',
  });
  expect((await pending(w.admin)).map((row) => row.id)).toContain(spam.id);
  expect(
    (
      await send(
        w.admin,
        'POST',
        `/formRequests/${spam.id as string}/restore`,
        {},
      )
    ).status,
  ).toBe(404);
  expect((await send(w.admin, 'GET', '/formRequests?view=other')).status).toBe(
    400,
  );

  // Someone who may only read cannot decide.
  await submit(request as Request, asking('third@example.test'));
  const third = (await pending(w.admin)).find(
    ({ email: address }) => address === 'third@example.test',
  )!;
  const nobody = await person(testApp, w.admin, []);
  expect(
    (
      await send(
        nobody,
        'POST',
        `/formRequests/${third.id as string}/ignore`,
        {},
      )
    ).status,
  ).toBe(403);
});
