import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { notificationServiceToken } from '@nocobase/app-plugin-notification/server';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { expect, vi } from 'vitest';

import { supportInboxToken } from '../../server/providers/inbox.js';
import { createStandaloneServer } from '../../server/standalone.js';
import { inboxRuntime, recordNotices } from '../../server/support/inbox.js';
import { localDate, addDays } from '../../server/support/values.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    // The example service catalog: tickets need a default service.
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

type Session = Awaited<ReturnType<typeof signIn>>;
type TestApp = Parameters<typeof signIn>[0];
type Body = Record<string, any>;
type App = { container: { resolve<T>(token: unknown): T } };

const operationKey = () => `${Date.now()}.${randomUUID()}`;

async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
  key: string = operationKey(),
) {
  const response = await session.fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': key,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : undefined) as Body,
  };
}

async function person(
  testApp: TestApp,
  admin: Session,
  username: string,
  sets: string[],
): Promise<Session> {
  const credentials = {
    name: username,
    username,
    email: `${username}@example.test`,
    password: 'Support-test-123!',
  };
  const created = await send(admin, 'POST', '/users', {
    ...credentials,
    roleScopes: { app: sets },
  });
  expect(created.status).toBe(201);
  return signIn(testApp, { username, password: credentials.password });
}

const inboxOf = (app: unknown) =>
  (app as App).container.resolve<{
    flush(retry?: boolean): Promise<Body>;
    remind(now?: Date): Promise<Body>;
  }>(supportInboxToken);

async function noticesOf(app: unknown, userId: string, type?: string) {
  const connection = (app as App).container
    .resolve<{ connection(): any }>(databaseManagerToken)
    .connection();
  let query = connection.query
    .selectFrom('supportNotices')
    .selectAll()
    .where('userId', '=', userId);
  if (type) query = query.where('type', '=', type);
  return (await query.orderBy('createdAt', 'asc').execute()) as Body[];
}

const parsed = (value: unknown): Body => {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current);
  return current as Body;
};

let worlds = 0;

async function world(testApp: TestApp) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, `inagent${n}`, ['support-agent']);
  const other = await person(testApp, admin, `inother${n}`, ['support-agent']);
  const lead = await person(testApp, admin, `inlead${n}`, [
    'support-supervisor',
  ]);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `收件箱客户${n}`,
      ownerId: lead.user.id,
    })
  ).body.data;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: '韩梅梅',
      email: `inbox-customer${n}@example.test`,
      companyId: company.id,
    })
  ).body.data;
  return { admin, agent, other, lead, company, contact };
}

const newTicket = async (
  session: Session,
  w: Body,
  ownerId: string,
  key = operationKey(),
) =>
  send(
    session,
    'POST',
    '/tickets',
    {
      title: `打印机报错 ${key.slice(-4)}`,
      companyId: w.company.id,
      contactId: w.contact.id,
      ownerId,
    },
    key,
  );

test('declares every route and asks for a session', async ({
  app,
  request,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  for (const path of ['/inbox/notices?ids=x', '/me/notificationPreferences'])
    expect({ path, status: (await request(path)).status }).toEqual({
      path,
      status: 401,
    });
});

test('an owner someone else chose is told once, with what the inbox renders', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp);
  const { agent, other, lead } = w;
  const inbox = inboxOf(app);

  const key = operationKey();
  const created = await newTicket(lead, w, agent.user.id, key);
  expect(created.status).toBe(201);
  await newTicket(lead, w, agent.user.id, key); // a replay records nothing new
  await newTicket(agent, w, agent.user.id); // taking one's own ticket tells nobody
  await inbox.flush();
  await inbox.flush();
  const [notice, ...more] = await noticesOf(
    app,
    agent.user.id,
    'ticketAssigned',
  );
  expect(more).toEqual([]);
  expect(notice).toMatchObject({
    status: 'sent',
    kind: 'info',
    subjectType: 'ticket',
    subjectId: created.body.data.id,
    subjectLabel: `#${created.body.data.number}`,
    targetPath: `/my-tickets/${created.body.data.id}`,
  });
  expect(notice!.notificationId).toBeTruthy();
  expect(parsed(notice!.data)).toEqual({
    actor: { id: lead.user.id, name: lead.user.name },
    rule: null,
    ticket: {
      id: created.body.data.id,
      number: created.body.data.number,
      title: created.body.data.title,
    },
  });
  expect(notice!.title).toContain(`#${created.body.data.number}`);
  expect(notice!.title).toContain(lead.user.name);

  // The inbox block reads it back by notification id; another person's ids say nothing.
  const read = await send(
    agent,
    'GET',
    `/inbox/notices?ids=${notice!.notificationId},unknown`,
  );
  expect(read.body.data).toEqual([
    {
      notificationId: notice!.notificationId,
      source: 'support',
      kind: 'info',
      type: 'ticketAssigned',
      subject: {
        type: 'ticket',
        id: created.body.data.id,
        label: `#${created.body.data.number}`,
      },
      decisionKey: null,
      data: parsed(notice!.data),
      count: 1,
      resolvedAt: null,
      outcome: null,
    },
  ]);
  expect(
    (await send(other, 'GET', `/inbox/notices?ids=${notice!.notificationId}`))
      .body.data,
  ).toEqual([]);

  // It reaches the in-app inbox with its route.
  let items: Body[] = [];
  for (let i = 0; i < 50 && !items.length; i++) {
    items = (
      (await send(agent, 'GET', '/notificationInApp/messages')).body
        .data as Body[]
    ).filter((item) => item.notificationId === notice!.notificationId);
    if (!items.length) await new Promise((resolve) => setTimeout(resolve, 100));
  }
  expect(items[0]).toMatchObject({
    title: notice!.title,
    target: { type: 'route', path: `/my-tickets/${created.body.data.id}` },
  });

  // Reassigning tells the new owner, never the person who did it.
  const ticket = created.body.data;
  expect(
    (
      await send(lead, 'PATCH', `/tickets/${ticket.id}`, {
        version: ticket.version,
        ownerId: other.user.id,
      })
    ).status,
  ).toBe(200);
  await inbox.flush();
  expect(await noticesOf(app, other.user.id, 'ticketAssigned')).toHaveLength(1);
  expect(await noticesOf(app, lead.user.id, 'ticketAssigned')).toEqual([]);

  // Tasks alike: on creation and on a change of owner, by someone else.
  const task = (
    await send(lead, 'POST', '/tasks', {
      title: '回访客户',
      ownerId: agent.user.id,
    })
  ).body.data;
  await send(agent, 'POST', '/tasks', {
    title: '我自己的',
    ownerId: agent.user.id,
  });
  await send(agent, 'PATCH', `/tasks/${task.id}`, {
    version: task.version,
    ownerId: other.user.id,
  });
  await inbox.flush();
  const assigned = await noticesOf(app, agent.user.id, 'taskAssigned');
  expect(assigned).toHaveLength(1);
  expect(parsed(assigned[0]!.data)).toEqual({
    actor: { id: lead.user.id, name: lead.user.name },
    task: { id: task.id, title: '回访客户' },
  });
  expect(assigned[0]!.targetPath).toBe(`/my-tickets/tasks/${task.id}`);
  expect(assigned[0]).toMatchObject({
    subjectType: 'task',
    subjectId: task.id,
    subjectLabel: null,
  });
  expect(await noticesOf(app, other.user.id, 'taskAssigned')).toHaveLength(1);
});

test('a task comment tells each colleague it mentions, once, never the writer or someone unknown', async ({
  app,
  testApp,
}) => {
  const { agent, other, lead } = await world(testApp);
  const inbox = inboxOf(app);
  const task = (
    await send(lead, 'POST', '/tasks', {
      title: '整理对接方案',
      ownerId: lead.user.id,
    })
  ).body.data;
  const mention = (id: string, name: string) =>
    `[@${name}](mention://user/${encodeURIComponent(id)})`;
  const posted = await send(lead, 'POST', `/tasks/${task.id}/entries`, {
    type: 'note',
    content: `${mention(agent.user.id, agent.user.name)} 和 ${mention(other.user.id, other.user.name)} 看一下，${mention(agent.user.id, agent.user.name)} 先回；${mention(lead.user.id, lead.user.name)} ${mention('nobody', 'Nobody')}`,
  });
  expect(posted.status).toBe(201);
  // Plain text names no one.
  await send(lead, 'POST', `/tasks/${task.id}/entries`, {
    type: 'note',
    content: `@${agent.user.name} 没有选中的不算`,
  });
  await inbox.flush();
  const mentioned = await noticesOf(app, agent.user.id, 'taskMentioned');
  expect(mentioned).toHaveLength(1);
  expect(parsed(mentioned[0]!.data)).toEqual({
    actor: { id: lead.user.id, name: lead.user.name },
    task: { id: task.id, title: '整理对接方案' },
  });
  expect(mentioned[0]).toMatchObject({
    subjectType: 'task',
    subjectId: task.id,
    targetPath: `/my-tickets/tasks/${task.id}`,
  });
  expect(await noticesOf(app, other.user.id, 'taskMentioned')).toHaveLength(1);
  expect(await noticesOf(app, lead.user.id, 'taskMentioned')).toEqual([]);
});

test('a customer message tells the owner and participants, never who recorded it or a customer', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp);
  const { agent, other, lead, contact } = w;
  const inbox = inboxOf(app);
  // The customer submits it in the portal; the lead gives it to the agent, with a participant.
  const portal = await send(lead, 'PATCH', `/contacts/${contact.id}`, {
    version: contact.version,
    portalAccess: true,
  });
  const customer = await signIn(testApp, {
    email: contact.email,
    password: portal.body.data.portal.initialPassword,
  });
  const submitted = await send(customer, 'POST', '/portal/tickets', {
    title: '打印机报错',
    description: '一直卡纸',
  });
  expect(submitted.status).toBe(201);
  const ticketId = submitted.body.data.id as string;
  const read = (await send(lead, 'GET', `/tickets/${ticketId}`)).body.data;
  const shared = await send(lead, 'PATCH', `/tickets/${ticketId}`, {
    version: read.version,
    ownerId: agent.user.id,
    participantIds: [other.user.id],
  });
  expect(shared.status).toBe(200);
  const ticket = shared.body.data;

  // Written in the portal: the owner and the participant hear of it; the customer receives nothing, ever.
  expect(
    (
      await send(customer, 'POST', `/portal/tickets/${ticket.id}/messages`, {
        content: '还是不行',
      })
    ).status,
  ).toBe(201);
  await inbox.flush();
  const owner = await noticesOf(app, agent.user.id, 'ticketCustomerMessage');
  expect(owner).toHaveLength(1);
  expect(owner[0]!.targetPath).toBe(`/my-tickets/${ticket.id}`);
  expect(parsed(owner[0]!.data)).toMatchObject({
    role: 'owner',
    recordedBy: null,
  });
  const [heard] = await noticesOf(app, other.user.id, 'ticketCustomerMessage');
  expect(parsed(heard!.data)).toMatchObject({
    ticket: { id: ticket.id, number: ticket.number },
    customer: { id: contact.id, name: '韩梅梅' },
    role: 'participant',
    recordedBy: null,
  });

  const customerId = portal.body.data.portal.userId as string;
  const connection = (app as App).container
    .resolve<{ connection(): any }>(databaseManagerToken)
    .connection();
  await recordNotices(connection, [
    {
      key: `test:${randomUUID()}`,
      userId: customerId,
      type: 'ticketAssigned',
      subject: null,
      data: {},
      targetPath: null,
      params: { label: '#1', title: 'x' },
    },
  ]);
  await inbox.flush();
  expect(await noticesOf(app, customerId)).toMatchObject([
    { status: 'skipped', skipReason: 'recipient', notificationId: null },
  ]);
  // A customer has no inbox of their own.
  expect(
    (await send(customer, 'GET', '/me/notificationPreferences')).body.error
      .reason,
  ).toBe('PORTAL_ACCOUNT_NOT_ALLOWED');
  expect((await send(customer, 'GET', '/inbox/notices?ids=x')).status).toBe(
    403,
  );
});

test('each person chooses which types reach them, saved with a version', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp);
  const { agent, other, lead } = w;
  const initial = await send(agent, 'GET', '/me/notificationPreferences');
  expect(initial.body.data).toMatchObject({ version: 0, updatedAt: null });
  expect(Object.values(initial.body.data.types)).toHaveLength(20);
  expect(Object.values(initial.body.data.types).every(Boolean)).toBe(true);

  const saved = await send(agent, 'PUT', '/me/notificationPreferences', {
    version: 0,
    types: { ticketAssigned: false },
  });
  expect(saved.status).toBe(200);
  expect(saved.body.data).toMatchObject({
    version: 1,
    types: { ticketAssigned: false, taskAssigned: true },
  });
  const stale = await send(agent, 'PUT', '/me/notificationPreferences', {
    version: 0,
    types: { taskAssigned: false },
  });
  expect(stale.status).toBe(409);
  expect(stale.body.error.metadata.record).toMatchObject({
    version: 1,
    types: { ticketAssigned: false, taskAssigned: true },
  });
  expect(
    (
      await send(agent, 'PUT', '/me/notificationPreferences', {
        version: 1,
        types: { bogus: true },
      })
    ).status,
  ).toBe(400);
  // Only one's own: a colleague's are untouched.
  expect(
    (await send(other, 'GET', '/me/notificationPreferences')).body.data.types
      .ticketAssigned,
  ).toBe(true);

  // Read when sending: the type turned off is skipped, the others still arrive.
  await newTicket(lead, w, agent.user.id);
  await send(lead, 'POST', '/tasks', { title: '照常', ownerId: agent.user.id });
  await inboxOf(app).flush();
  expect(await noticesOf(app, agent.user.id, 'ticketAssigned')).toMatchObject([
    { status: 'skipped', skipReason: 'preference' },
  ]);
  expect(await noticesOf(app, agent.user.id, 'taskAssigned')).toMatchObject([
    { status: 'sent' },
  ]);
});

test('a failed send never fails the business write, and is retried', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp);
  const { agent, lead } = w;
  const service = (app as App).container.resolve<Body>(
    notificationServiceToken,
  );
  const spy = vi
    .spyOn(service, 'send')
    .mockRejectedValue(Object.assign(new Error('down'), { code: 'DOWN' }));
  try {
    const created = await newTicket(lead, w, agent.user.id);
    expect(created.status).toBe(201);
    await inboxOf(app).flush();
    expect(await noticesOf(app, agent.user.id, 'ticketAssigned')).toMatchObject(
      [
        {
          status: 'pending',
          attempts: 1,
          lastError: 'DOWN',
          notificationId: null,
        },
      ],
    );
  } finally {
    spy.mockRestore();
  }
  // Even recording the fact may fail: the write still succeeds, and nothing is half-written.
  const render = vi
    .spyOn(inboxRuntime.current!, 'render')
    .mockImplementation(() => {
      throw new Error('broken wording');
    });
  try {
    const task = await send(lead, 'POST', '/tasks', {
      title: '照常创建',
      ownerId: agent.user.id,
    });
    expect(task.status).toBe(201);
    expect(await noticesOf(app, agent.user.id, 'taskAssigned')).toEqual([]);
  } finally {
    render.mockRestore();
  }
  // A plain flush leaves it for the reminder task, which retries it.
  await inboxOf(app).flush();
  expect(
    (await noticesOf(app, agent.user.id, 'ticketAssigned'))[0]!.status,
  ).toBe('pending');
  await inboxOf(app).flush(true);
  expect(await noticesOf(app, agent.user.id, 'ticketAssigned')).toMatchObject([
    { status: 'sent', attempts: 2, lastError: null },
  ]);
});

test('an approval submitted is told to its approver until it is decided or withdrawn, and a decision to its applicant', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp);
  const { agent, lead } = w;
  const ticket = (await newTicket(agent, w, agent.user.id)).body.data;
  const items = (await send(lead, 'GET', '/approvalItems')).body.data as Body[];
  const refund = items.find((item) => item.key === 'refund')!;
  const refresh = vi.spyOn(inboxRuntime.current!, 'refresh');
  try {
    const submit = async () =>
      (
        await send(agent, 'POST', '/approvals', {
          ticketId: ticket.id,
          itemId: refund.id,
          description: '退款',
          amount: '20',
          approverId: lead.user.id,
          submit: true,
        })
      ).body.data;
    const approved = await submit();
    expect(refresh).toHaveBeenCalledWith([lead.user.id]);
    refresh.mockClear();
    await send(lead, 'POST', `/lifecycles/approvals/${approved.id}/fire`, {
      transition: 'approve',
      input: { comment: '同意' },
      requestId: randomUUID(),
    });
    expect(refresh).toHaveBeenCalledWith([lead.user.id]);
    const withdrawn = await submit();
    await send(agent, 'POST', `/lifecycles/approvals/${withdrawn.id}/fire`, {
      transition: 'withdraw',
      input: {},
      requestId: randomUUID(),
    });
    await inboxOf(app).flush();
    // The approver is told of each submission, where approvals wait on them; neither still stands, one decided and
    // one withdrawn.
    const requested = await noticesOf(app, lead.user.id, 'approvalRequested');
    expect(requested).toHaveLength(2);
    expect(requested[0]).toMatchObject({
      status: 'sent',
      subjectType: 'approval',
      subjectId: approved.id,
      subjectLabel: `A-${approved.number}`,
      targetPath: `/approvals/approver/${approved.id}`,
    });
    expect(parsed(requested[0]!.data)).toEqual({
      approval: {
        id: approved.id,
        number: approved.number,
        item: { id: refund.id, key: 'refund', name: null },
      },
      applicant: { id: agent.user.id, name: agent.user.name },
    });
    expect(requested.map((row) => row.resolvedAt !== null)).toEqual([
      true,
      true,
    ]);
    expect(requested[1]).toMatchObject({ subjectId: withdrawn.id });
    // A third still waits: its request stands until someone decides it.
    const waiting = await submit();
    await inboxOf(app).flush();
    const open = (
      await noticesOf(app, lead.user.id, 'approvalRequested')
    ).filter((row) => row.resolvedAt === null);
    expect(open.map((row) => row.subjectId)).toEqual([waiting.id]);
    // Whoever submits is never told of their own request.
    expect(await noticesOf(app, agent.user.id, 'approvalRequested')).toEqual(
      [],
    );
    const decided = await noticesOf(app, agent.user.id, 'approvalDecided');
    expect(decided).toHaveLength(1);
    expect(decided[0]).toMatchObject({
      status: 'sent',
      subjectType: 'approval',
      subjectLabel: `A-${approved.number}`,
      targetPath: `/approvals/mine/${approved.id}`,
    });
    expect(parsed(decided[0]!.data)).toEqual({
      approval: {
        id: approved.id,
        number: approved.number,
        item: { id: refund.id, key: 'refund', name: null },
      },
      outcome: 'approved',
      approver: { id: lead.user.id, name: lead.user.name },
      comment: '同意',
    });
  } finally {
    refresh.mockRestore();
  }
});

test('a comment on an approval is kept with it and told to its applicant and approver, not to its writer', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp);
  const { admin, agent, lead } = w;
  // A colleague with no approvals action at all.
  const nobody = await person(testApp, admin, `innobody${Date.now()}`, []);
  const ticket = (await newTicket(agent, w, agent.user.id)).body.data;
  const items = (await send(lead, 'GET', '/approvalItems')).body.data as Body[];
  const refund = items.find((item) => item.key === 'refund')!;
  const approval = (
    await send(agent, 'POST', '/approvals', {
      ticketId: ticket.id,
      itemId: refund.id,
      description: '退款',
      approverId: lead.user.id,
      submit: true,
    })
  ).body.data;
  const path = `/approvals/${approval.id}/comments`;

  // Whoever may not open it may not comment; an empty comment is refused.
  expect((await send(nobody, 'POST', path, { content: '看看' })).status).toBe(
    403,
  );
  expect((await send(lead, 'POST', path, { content: '   ' })).status).toBe(400);

  // The approver asks; the approval answers with the comment, by its writer.
  const asked = await send(lead, 'POST', path, {
    content: '合同条款对得上吗？',
  });
  expect(asked.status).toBe(201);
  expect(asked.body.data.comments).toMatchObject([
    {
      author: { id: lead.user.id, name: lead.user.name },
      content: '合同条款对得上吗？',
    },
  ]);
  await inboxOf(app).flush();
  // The applicant is told, at their own approval; the writer is not.
  const told = await noticesOf(app, agent.user.id, 'approvalCommented');
  expect(told).toHaveLength(1);
  expect(told[0]).toMatchObject({
    status: 'sent',
    subjectType: 'approval',
    targetPath: `/approvals/mine/${approval.id}`,
  });
  expect(parsed(told[0]!.data)).toMatchObject({
    actor: { id: lead.user.id },
    comment: '合同条款对得上吗？',
  });
  expect(await noticesOf(app, lead.user.id, 'approvalCommented')).toEqual([]);

  // The applicant answers: the approver is told, where approvals wait on them.
  await send(agent, 'POST', path, { content: '对得上，见附件。' });
  await inboxOf(app).flush();
  const answered = await noticesOf(app, lead.user.id, 'approvalCommented');
  expect(answered).toHaveLength(1);
  expect(answered[0]).toMatchObject({
    targetPath: `/approvals/approver/${approval.id}`,
  });
  const read = (await send(agent, 'GET', `/approvals/${approval.id}`)).body
    .data;
  expect(read.comments.map((comment: Body) => comment.content)).toEqual([
    '合同条款对得上吗？',
    '对得上，见附件。',
  ]);

  // A draft deleted takes its comments with it.
  const draft = (
    await send(agent, 'POST', '/approvals', {
      ticketId: ticket.id,
      itemId: refund.id,
      description: '草稿',
      submit: false,
    })
  ).body.data;
  await send(agent, 'POST', `/approvals/${draft.id}/comments`, {
    content: '先存着',
  });
  expect((await send(agent, 'DELETE', `/approvals/${draft.id}`)).status).toBe(
    204,
  );
});

test('the reminders tell each due fact once, a recomputed due time again, and settle what no longer holds', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp);
  const { agent, lead, company } = w;
  const inbox = inboxOf(app);
  const ticket = (await newTicket(lead, w, agent.user.id)).body.data;
  const timerOf = async () =>
    (await send(agent, 'GET', `/tickets/${ticket.id}`)).body.data.sla.timers
      .firstResponse;
  const first = await timerOf();
  const due = new Date(first.dueAt).getTime();
  const at = (ms: number) => new Date(ms);
  const sla = async () =>
    (await noticesOf(app, agent.user.id)).filter((row) =>
      String(row.type).startsWith('ticketSla'),
    );

  await inbox.remind(at(due - 60_000));
  await inbox.remind(at(due - 30_000));
  expect(await sla()).toMatchObject([
    { type: 'ticketSlaWarning', status: 'sent', resolvedAt: null },
  ]);
  expect(parsed((await sla())[0]!.data)).toEqual({
    ticket: { id: ticket.id, number: ticket.number, title: ticket.title },
    timer: 'firstResponse',
    dueAt: first.dueAt,
  });

  // A new priority recomputes the due time: a new fact, and the old warning no longer holds.
  const current = (await send(agent, 'GET', `/tickets/${ticket.id}`)).body.data;
  await send(lead, 'PATCH', `/tickets/${ticket.id}`, {
    version: current.version,
    priority: 'low',
  });
  const later = await timerOf();
  expect(later.dueAt).not.toBe(first.dueAt);
  const laterDue = new Date(later.dueAt).getTime();
  await inbox.remind(at(laterDue - 60_000));
  let rows = await sla();
  expect(rows.map((row) => [row.type, Boolean(row.resolvedAt)])).toEqual([
    ['ticketSlaWarning', true],
    ['ticketSlaWarning', false],
  ]);
  await inbox.remind(at(laterDue + 60_000));
  rows = await sla();
  expect(rows.map((row) => [row.type, Boolean(row.resolvedAt)])).toEqual([
    ['ticketSlaWarning', true],
    ['ticketSlaWarning', true],
    ['ticketSlaBreached', false],
  ]);
  // Answered: the breach is settled, and nothing new is told.
  await send(agent, 'POST', `/tickets/${ticket.id}/entries`, {
    type: 'reply',
    content: '我们在处理',
  });
  await inbox.remind(at(laterDue + 120_000));
  rows = await sla();
  expect(rows).toHaveLength(3);
  expect(rows.every((row) => row.resolvedAt)).toBe(true);

  // A task due within 24 hours, once per due time.
  const now = Date.now();
  const task = (
    await send(lead, 'POST', '/tasks', {
      title: '寄回配件',
      ownerId: agent.user.id,
      dueAt: new Date(now + 2 * 3600_000).toISOString(),
    })
  ).body.data;
  await inbox.remind(at(now));
  await inbox.remind(at(now + 60_000));
  expect(await noticesOf(app, agent.user.id, 'taskDueSoon')).toHaveLength(1);
  const moved = await send(lead, 'PATCH', `/tasks/${task.id}`, {
    version: task.version,
    dueAt: new Date(now + 3 * 3600_000).toISOString(),
  });
  expect(moved.status).toBe(200);
  await inbox.remind(at(now + 120_000));
  const dueSoon = await noticesOf(app, agent.user.id, 'taskDueSoon');
  expect(dueSoon.map((row) => Boolean(row.resolvedAt))).toEqual([true, false]);
  expect(parsed(dueSoon[1]!.data)).toEqual({
    task: { id: task.id, title: '寄回配件' },
    dueAt: new Date(now + 3 * 3600_000).toISOString(),
  });
  await send(agent, 'POST', `/lifecycles/tasks/${task.id}/fire`, {
    transition: 'complete',
    input: {},
    requestId: randomUUID(),
  });
  await inbox.remind(at(now + 180_000));
  expect(
    (await noticesOf(app, agent.user.id, 'taskDueSoon')).every(
      (row) => row.resolvedAt,
    ),
  ).toBe(true);

  // A service entering its last 30 days tells the company owner once; renewing it settles that.
  const today = localDate();
  const term = await send(lead, 'POST', `/companies/${company.id}/services`, {
    serviceId: 'service-standard',
    startDate: addDays(today, -300),
    endDate: addDays(today, 10),
  });
  expect(term.status).toBe(201);
  await inbox.remind();
  await inbox.remind();
  const expiring = await noticesOf(app, lead.user.id, 'serviceExpiring');
  expect(expiring).toHaveLength(1);
  expect(expiring[0]!.targetPath).toBe(`/companies/${company.id}/services`);
  expect(expiring[0]).toMatchObject({
    subjectType: 'company',
    subjectId: company.id,
    subjectLabel: null,
  });
  expect(parsed(expiring[0]!.data)).toMatchObject({
    company: { id: company.id, name: company.name },
    service: { id: 'service-standard' },
    companyServiceId: term.body.data.id,
    startsOn: addDays(today, -300),
    endsOn: addDays(today, 10),
  });
  await send(lead, 'PATCH', `/companyServices/${term.body.data.id}`, {
    version: term.body.data.version,
    endDate: addDays(today, 365),
  });
  const result = await inbox.remind();
  expect(result.settled).toBeGreaterThanOrEqual(1);
  expect(
    (await noticesOf(app, lead.user.id, 'serviceExpiring'))[0]!.resolvedAt,
  ).toBeTruthy();
  // The run reports with stable keys.
  expect(Object.keys(result).sort()).toEqual(
    [
      'customerSilent',
      'failed',
      'retrying',
      'sent',
      'servicesExpiring',
      'settled',
      'skippedByPreference',
      'skippedRecipient',
      'slaBreaches',
      'slaWarnings',
      'tasksDueSoon',
    ].sort(),
  );
});

test('a reminder follows the owner: the old one is settled, the new owner told once, and changing back tells nobody twice', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp);
  const { agent, other, lead, company } = w;
  const inbox = inboxOf(app);
  const current = (rows: Body[]) =>
    rows.filter((row) => !row.resolvedAt).length;
  const reassign = async (path: string, ownerId: string) => {
    const read = (await send(lead, 'GET', path)).body.data;
    const saved = await send(lead, 'PATCH', path, {
      version: read.version,
      ownerId,
    });
    expect(saved.status).toBe(200);
  };

  // A ticket in its SLA warning period.
  const ticket = (await newTicket(lead, w, agent.user.id)).body.data;
  const due = new Date(
    (await send(agent, 'GET', `/tickets/${ticket.id}`)).body.data.sla.timers
      .firstResponse.dueAt,
  ).getTime();
  const warning = async (userId: string) =>
    noticesOf(app, userId, 'ticketSlaWarning');
  await inbox.remind(new Date(due - 60_000));
  expect(current(await warning(agent.user.id))).toBe(1);

  await reassign(`/tickets/${ticket.id}`, other.user.id);
  await inbox.remind(new Date(due - 50_000));
  await inbox.remind(new Date(due - 40_000));
  expect(await warning(agent.user.id)).toMatchObject([
    { resolvedAt: expect.anything() },
  ]);
  expect(await warning(other.user.id)).toMatchObject([
    { status: 'sent', resolvedAt: null },
  ]);

  await reassign(`/tickets/${ticket.id}`, agent.user.id);
  await inbox.remind(new Date(due - 30_000));
  const back = await warning(agent.user.id);
  expect(back).toHaveLength(1);
  expect(current(back)).toBe(1);
  expect(current(await warning(other.user.id))).toBe(0);

  // A task due soon.
  const now = Date.now();
  const task = (
    await send(lead, 'POST', '/tasks', {
      title: '换新',
      ownerId: agent.user.id,
      dueAt: new Date(now + 3600_000).toISOString(),
    })
  ).body.data;
  await inbox.remind(new Date(now));
  await reassign(`/tasks/${task.id}`, other.user.id);
  await inbox.remind(new Date(now + 60_000));
  await inbox.remind(new Date(now + 90_000));
  const taskReminders = async (userId: string) =>
    (await noticesOf(app, userId, 'taskDueSoon')).filter(
      (row) => row.subjectId === task.id,
    );
  expect(current(await taskReminders(agent.user.id))).toBe(0);
  expect(await taskReminders(other.user.id)).toMatchObject([
    { resolvedAt: null },
  ]);

  // A company's expiring service.
  const today = localDate();
  await send(lead, 'POST', `/companies/${company.id}/services`, {
    serviceId: 'service-standard',
    startDate: addDays(today, -100),
    endDate: addDays(today, 5),
  });
  await inbox.remind();
  expect(current(await noticesOf(app, lead.user.id, 'serviceExpiring'))).toBe(
    1,
  );
  await reassign(`/companies/${company.id}`, agent.user.id);
  await inbox.remind();
  await inbox.remind();
  expect(current(await noticesOf(app, lead.user.id, 'serviceExpiring'))).toBe(
    0,
  );
  expect(await noticesOf(app, agent.user.id, 'serviceExpiring')).toMatchObject([
    { status: 'sent', resolvedAt: null },
  ]);
});
