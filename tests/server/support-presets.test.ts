import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { expect } from 'vitest';

import { supportInboxToken } from '../../server/providers/inbox.js';
import { lifecycleRuntimeToken } from '../../server/providers/lifecycles.js';
import { createStandaloneServer } from '../../server/standalone.js';
import { addDays, localDate } from '../../server/support/values.js';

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
const DAY = 86_400_000;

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
) {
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

const db = (app: unknown) =>
  (app as App).container
    .resolve<{ connection(): any }>(databaseManagerToken)
    .connection();
const inbox = (app: unknown) =>
  (app as App).container.resolve<{
    flush(retry?: boolean): Promise<Body>;
    remind(now?: Date): Promise<Body>;
  }>(supportInboxToken);
const runtime = (app: unknown) =>
  (app as App).container.resolve<{ runTriggers(): Promise<unknown> }>(
    lifecycleRuntimeToken,
  );

async function noticesOf(app: unknown, userId: string, type: string) {
  return (await db(app)
    .query.selectFrom('supportNotices')
    .selectAll()
    .where('userId', '=', userId)
    .where('type', '=', type)
    .orderBy('createdAt', 'asc')
    .execute()) as Body[];
}

const parsed = (value: unknown): Body => {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current);
  return current as Body;
};

async function substatusId(app: unknown, key: string): Promise<string> {
  const row = await db(app)
    .query.selectFrom('ticketSubstatuses')
    .select('id')
    .where('key', '=', key)
    .executeTakeFirst();
  return String(row.id);
}

/** Moves a ticket's last status change back in time, as if it had waited that long. */
async function waited(app: unknown, ticketId: string, days: number) {
  await db(app)
    .query.updateTable('tickets')
    .set({ statusChangedAt: new Date(Date.now() - days * DAY) })
    .where('id', '=', ticketId)
    .execute();
}

const fire = (
  session: Session,
  lifecycle: string,
  id: string,
  transition: string,
  input: Body = {},
) =>
  send(session, 'POST', `/lifecycles/${lifecycle}/${id}/fire`, {
    transition,
    input,
    requestId: randomUUID(),
  });

const actions = async (session: Session, ticketId: string) =>
  (
    (await send(session, 'GET', `/tickets/${ticketId}/entries`)).body
      .data as Body[]
  ).map((entry) => entry.action);

let worlds = 0;

async function world(testApp: TestApp, app: unknown) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, `pagent${n}`, ['support-agent']);
  const other = await person(testApp, admin, `pother${n}`, ['support-agent']);
  const lead = await person(testApp, admin, `plead${n}`, [
    'support-supervisor',
  ]);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `预置客户${n}`,
      ownerId: lead.user.id,
    })
  ).body.data;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: '李雷',
      email: `preset-customer${n}@example.test`,
      companyId: company.id,
    })
  ).body.data;
  // Each world starts without rules, with the presets as shipped.
  await db(app).query.deleteFrom('assignmentRules').allowAllRows().execute();
  await db(app).query.deleteFrom('supportSettings').allowAllRows().execute();
  return { admin, agent, other, lead, company, contact };
}

const ticketFor = async (session: Session, w: Body, extra: Body = {}) =>
  (
    await send(session, 'POST', '/tickets', {
      title: `电脑蓝屏 ${randomUUID().slice(0, 4)}`,
      companyId: w.company.id,
      contactId: w.contact.id,
      ...extra,
    })
  ).body.data;

const rule = (session: Session, body: Body) =>
  send(session, 'POST', '/assignmentRules', {
    name: `规则 ${randomUUID().slice(0, 6)}`,
    ...body,
  });

test('declares every route and asks for a session', async ({
  app,
  request,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  for (const path of [
    '/assignmentRules',
    '/assignmentCandidates',
    '/supportSettings/reminders',
    '/supportSettings/assignment/history',
    '/workflows/presets',
    '/workflows/tickets/parameters/waitingCustomer/history',
  ])
    expect({ path, status: (await request(path)).status }).toEqual({
      path,
      status: 401,
    });
});

test('auto-assignment: the first matching rule chooses among eligible colleagues, or nobody', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  const { admin, agent, other, lead, contact } = w;

  // Settings, for supervisors only; the candidates are colleagues, never a portal account.
  expect((await send(agent, 'GET', '/assignmentRules')).status).toBe(403);
  const portal = await send(lead, 'PATCH', `/contacts/${contact.id}`, {
    version: contact.version,
    portalAccess: true,
  });
  const customerId = portal.body.data.portal.userId as string;
  const candidates = (
    (await send(lead, 'GET', '/assignmentCandidates?limit=500')).body
      .data as Body[]
  ).map((entry) => entry.id);
  expect(candidates).toContain(agent.user.id);
  expect(candidates).not.toContain(customerId);
  expect(
    (await rule(lead, { strategy: 'fixed', assigneeIds: [customerId] })).body
      .error.reason,
  ).toBe('ASSIGNEE_INVALID');
  expect(
    (
      await rule(lead, {
        strategy: 'fixed',
        assigneeIds: [agent.user.id, other.user.id],
      })
    ).body.error.reason,
  ).toBe('ASSIGNEES_INVALID');

  // A rule's name is at most thirty characters' width, a letter counting a half.
  for (const name of ['字'.repeat(31), 'x'.repeat(61)])
    expect(
      (
        await rule(lead, {
          name,
          priorities: ['urgent'],
          strategy: 'fixed',
          assigneeIds: [lead.user.id],
        })
      ).status,
    ).toBe(400);
  const urgent = await rule(lead, {
    name: '紧急工单',
    priorities: ['urgent'],
    strategy: 'fixed',
    assigneeIds: [lead.user.id],
  });
  expect(urgent.status).toBe(201);
  expect(urgent.body.data).toMatchObject({
    name: '紧急工单',
    number: 1,
    priorities: ['urgent'],
    assignees: [{ id: lead.user.id, enabled: true }],
  });
  expect(
    (
      await rule(lead, {
        name: '紧急工单'.toUpperCase(),
        strategy: 'fixed',
        assigneeIds: [lead.user.id],
      })
    ).status,
  ).toBe(409);
  const turns = await rule(lead, {
    name: '轮流',
    strategy: 'roundRobin',
    assigneeIds: [agent.user.id, other.user.id],
  });
  expect(turns.body.data.number).toBe(2);

  // First match: the urgent rule; then round-robin in turn, also for tickets created at the same time.
  const hot = await ticketFor(agent, w, { priority: 'urgent' });
  expect(hot.owner?.id ?? hot.ownerId).toBe(lead.user.id);
  const owners: string[] = [];
  for (let i = 0; i < 2; i++) owners.push((await ticketFor(agent, w)).ownerId);
  const together = await Promise.all(
    [0, 1, 2, 3].map(() => ticketFor(lead, w)),
  );
  owners.push(...together.map((ticket) => ticket.ownerId));
  expect(owners.filter((id) => id === agent.user.id)).toHaveLength(3);
  expect(owners.filter((id) => id === other.user.id)).toHaveLength(3);

  // A ticket created with an owner keeps it.
  expect((await ticketFor(agent, w, { ownerId: agent.user.id })).ownerId).toBe(
    agent.user.id,
  );

  // The timeline names the rule as text, by the system; the owner's notice carries it too.
  expect(
    (
      (await send(lead, 'GET', `/tickets/${hot.id}/entries`)).body
        .data as Body[]
    ).find((entry) => entry.action === 'assigned'),
  ).toMatchObject({
    actorType: 'system',
    changes: expect.arrayContaining([
      { field: 'ownerId', from: null, to: lead.user.id },
      { field: 'assignmentRuleId', from: null, to: urgent.body.data.id },
      { field: 'assignmentRuleName', from: null, to: '紧急工单' },
    ]),
  });
  await inbox(app).flush();
  const told = await noticesOf(app, lead.user.id, 'ticketAssigned');
  expect(parsed(told.at(-1)!.data)).toMatchObject({
    actor: null,
    rule: { id: urgent.body.data.id, name: '紧急工单' },
  });

  // Least load picks the one with fewer open tickets; a disabled person is skipped; nobody left: unassigned.
  await send(lead, 'DELETE', `/assignmentRules/${turns.body.data.id}`);
  await send(lead, 'DELETE', `/assignmentRules/${urgent.body.data.id}`);
  const fewest = await rule(lead, {
    name: '最少',
    sources: ['manual'],
    strategy: 'leastLoad',
    assigneeIds: [agent.user.id, other.user.id],
  });
  expect(fewest.status).toBe(201);
  const loads = async (id: string) =>
    Number(
      (
        await db(app)
          .query.selectFrom('tickets')
          .select((eb: any) => [eb.fn.countAll().as('n')])
          .where('ownerId', '=', id)
          .where('status', 'in', ['pending', 'paused'])
          .executeTakeFirst()
      ).n,
    );
  const lighter =
    (await loads(agent.user.id)) <= (await loads(other.user.id))
      ? agent.user.id
      : other.user.id;
  expect((await ticketFor(lead, w)).ownerId).toBe(lighter);
  expect(
    (await send(admin, 'POST', `/users/${lighter}/disable`, {})).status,
  ).toBe(200);
  const heavier = lighter === agent.user.id ? other.user.id : agent.user.id;
  expect((await ticketFor(lead, w)).ownerId).toBe(heavier);
  await send(admin, 'POST', `/users/${heavier}/disable`, {});
  expect((await ticketFor(lead, w)).ownerId).toBeNull();
  await send(admin, 'POST', `/users/${lighter}/enable`, {});
  await send(admin, 'POST', `/users/${heavier}/enable`, {});

  // The rule's source condition: a portal ticket does not match a manual-only rule.
  const customer = await signIn(testApp, {
    email: contact.email,
    password: portal.body.data.portal.initialPassword,
  });
  const submitted = await send(customer, 'POST', '/portal/tickets', {
    title: '登录不了',
    description: '一直转圈',
  });
  const portalTicket = (
    await send(lead, 'GET', `/tickets/${submitted.body.data.id}`)
  ).body.data;
  expect(portalTicket.ownerId).toBeNull();
  const portalRule = await rule(lead, {
    sources: ['portal'],
    strategy: 'fixed',
    assigneeIds: [other.user.id],
  });
  expect(portalRule.status).toBe(201);
  const second = await send(customer, 'POST', '/portal/tickets', {
    title: '还是登录不了',
    description: '转圈',
  });
  expect(
    (await send(lead, 'GET', `/tickets/${second.body.data.id}`)).body.data
      .ownerId,
  ).toBe(other.user.id);

  // Reorder is all or nothing.
  const listed = (await send(lead, 'GET', '/assignmentRules')).body
    .data as Body[];
  const stale = await send(lead, 'POST', '/assignmentRules/reorder', {
    order: listed.map((row) => ({ id: row.id, version: row.version + 1 })),
  });
  expect(stale.status).toBe(409);
  const reordered = await send(lead, 'POST', '/assignmentRules/reorder', {
    order: [...listed]
      .reverse()
      .map((row) => ({ id: row.id, version: row.version })),
  });
  expect(reordered.body.data.map((row: Body) => row.id)).toEqual(
    [...listed].reverse().map((row) => row.id),
  );

  // The switch turns the whole feature off.
  const assignment = (await send(lead, 'GET', '/supportSettings/assignment'))
    .body.data;
  expect(assignment).toMatchObject({ values: { enabled: true }, version: 0 });
  expect(
    (
      await send(lead, 'PUT', '/supportSettings/assignment', {
        version: 0,
        values: { enabled: false },
      })
    ).status,
  ).toBe(200);
  expect((await ticketFor(lead, w)).ownerId).toBeNull();
});

test('waiting for the customer: the owner is reminded, then the ticket closes, per the live parameters', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  const { agent, lead, contact } = w;
  const portal = await send(lead, 'PATCH', `/contacts/${contact.id}`, {
    version: contact.version,
    portalAccess: true,
  });
  const customer = await signIn(testApp, {
    email: contact.email,
    password: portal.body.data.portal.initialPassword,
  });
  const submitted = (
    await send(customer, 'POST', '/portal/tickets', {
      title: '打印机卡纸',
      description: '一直卡',
    })
  ).body.data;
  const read = (await send(lead, 'GET', `/tickets/${submitted.id}`)).body.data;
  await send(lead, 'PATCH', `/tickets/${submitted.id}`, {
    version: read.version,
    ownerId: agent.user.id,
  });
  // Paused, waiting for the customer (the paused default).
  expect((await fire(agent, 'tickets', submitted.id, 'pause')).status).toBe(
    200,
  );

  // Reminded once after `remindAfterDays` (3), counted from the last change.
  await waited(app, submitted.id, 2);
  await inbox(app).remind();
  expect(await noticesOf(app, agent.user.id, 'ticketCustomerSilent')).toEqual(
    [],
  );
  await waited(app, submitted.id, 4);
  await inbox(app).remind();
  await inbox(app).remind();
  const silent = await noticesOf(app, agent.user.id, 'ticketCustomerSilent');
  expect(silent).toHaveLength(1);
  expect(silent[0]).toMatchObject({
    status: 'sent',
    targetPath: `/my-tickets/${submitted.id}`,
  });
  expect(parsed(silent[0]!.data)).toMatchObject({
    ticket: { id: submitted.id, number: submitted.number },
    days: 4,
  });
  expect(parsed(silent[0]!.data).closeAt).toBe(
    new Date(
      new Date(parsed(silent[0]!.data).waitingSince).getTime() + 7 * DAY,
    ).toISOString(),
  );

  // Not yet 7 days: the trigger leaves it.
  await runtime(app).runTriggers();
  expect(
    (await send(lead, 'GET', `/tickets/${submitted.id}`)).body.data.status,
  ).toBe('paused');

  // A longer close time applies to the next check: 8 days are not enough for 10.
  const group = (
    await send(lead, 'GET', '/workflows/tickets')
  ).body.data.parameterGroups.find((g: Body) => g.key === 'waitingCustomer');
  const save = (revision: number, values: Body) =>
    send(lead, 'PUT', '/workflows/tickets/parameters/waitingCustomer', {
      revision,
      requestId: randomUUID(),
      values,
    });
  expect(
    (
      await save(group.revision, {
        waitingCustomerEnabled: true,
        remindAfterDays: 5,
        closeAfterDays: 5,
      })
    ).body.error.reason,
  ).toBe('CONFIGURATION_INVALID');
  const longer = await save(group.revision, {
    waitingCustomerEnabled: true,
    remindAfterDays: 3,
    closeAfterDays: 10,
  });
  expect(longer.status).toBe(200);
  expect(
    (
      await save(group.revision, {
        waitingCustomerEnabled: true,
        remindAfterDays: 3,
        closeAfterDays: 9,
      })
    ).status,
  ).toBe(409);
  await waited(app, submitted.id, 8);
  await runtime(app).runTriggers();
  expect(
    (await send(lead, 'GET', `/tickets/${submitted.id}`)).body.data.status,
  ).toBe('paused');

  // A sub-status change starts the wait again: the reminder no longer holds, and a scheduled ticket is never closed.
  const scheduled = await fire(
    agent,
    'tickets',
    submitted.id,
    'changePausedSubstatus',
    {
      substatusId: await substatusId(app, 'scheduled'),
      pausedUntil: new Date(Date.now() + 30 * DAY).toISOString(),
    },
  );
  expect(scheduled.status).toBe(200);
  await waited(app, submitted.id, 11);
  await runtime(app).runTriggers();
  await inbox(app).remind();
  expect(
    (await send(lead, 'GET', `/tickets/${submitted.id}`)).body.data.status,
  ).toBe('paused');
  expect(
    (await noticesOf(app, agent.user.id, 'ticketCustomerSilent'))[0]!
      .resolvedAt,
  ).toBeTruthy();

  // Back to waiting for the customer, 11 days ago: closed by the system with the `closed` sub-status.
  await fire(agent, 'tickets', submitted.id, 'changePausedSubstatus', {
    substatusId: await substatusId(app, 'waitingCustomer'),
  });
  await waited(app, submitted.id, 11);
  await runtime(app).runTriggers();
  const closed = (await send(lead, 'GET', `/tickets/${submitted.id}`)).body
    .data;
  expect(closed).toMatchObject({
    status: 'done',
    substatus: { id: await substatusId(app, 'closed') },
  });
  const entry = (
    (await send(lead, 'GET', `/tickets/${submitted.id}/entries`)).body
      .data as Body[]
  ).find((item) => item.action === 'autoClosed');
  expect(entry).toMatchObject({
    actorType: 'system',
    changes: expect.arrayContaining([
      { field: 'status', from: 'paused', to: 'done' },
      { field: 'closeAfterDays', from: null, to: 10 },
    ]),
  });
  // The customer sees it closed for no reply.
  expect(
    (await send(customer, 'GET', `/portal/tickets/${submitted.id}`)).body.data,
  ).toMatchObject({ customerStatus: 'closed', closedReason: 'noReply' });

  // History of the group: who saved what.
  const history = await send(
    lead,
    'GET',
    '/workflows/tickets/parameters/waitingCustomer/history',
  );
  expect(history.body.data).toMatchObject([
    {
      revision: 1,
      values: { closeAfterDays: 10 },
      actor: { id: lead.user.id },
    },
  ]);

  // Switched off: nothing is reminded or closed.
  const current = (
    await send(lead, 'GET', '/workflows/tickets')
  ).body.data.parameterGroups.find((g: Body) => g.key === 'waitingCustomer');
  await save(current.revision, {
    waitingCustomerEnabled: false,
    remindAfterDays: 3,
    closeAfterDays: 10,
  });
  const quiet = await ticketFor(lead, w, { ownerId: agent.user.id });
  await fire(agent, 'tickets', quiet.id, 'pause');
  await waited(app, quiet.id, 20);
  await runtime(app).runTriggers();
  await inbox(app).remind();
  expect(
    (await send(lead, 'GET', `/tickets/${quiet.id}`)).body.data.status,
  ).toBe('paused');
  expect(
    (await noticesOf(app, agent.user.id, 'ticketCustomerSilent')).filter(
      (row) => row.subjectId === quiet.id,
    ),
  ).toEqual([]);
  await save(current.revision + 1, {
    waitingCustomerEnabled: true,
    remindAfterDays: 3,
    closeAfterDays: 7,
  });
});

test('a completed task brings its open tickets back: only one waiting internally moves, the others are told', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  const { agent, lead } = w;
  const waitingInternal = await substatusId(app, 'waitingInternal');
  const waitingTicket = await ticketFor(lead, w, { ownerId: agent.user.id });
  await fire(agent, 'tickets', waitingTicket.id, 'changePendingSubstatus', {
    substatusId: waitingInternal,
  });
  const working = await ticketFor(lead, w, { ownerId: agent.user.id });
  const finished = await ticketFor(lead, w, { ownerId: agent.user.id });
  await fire(agent, 'tickets', finished.id, 'complete');
  const task = (
    await send(lead, 'POST', '/tasks', {
      title: '寄出备件',
      ownerId: lead.user.id,
      ticketIds: [waitingTicket.id, working.id, finished.id],
    })
  ).body.data;
  expect((await fire(lead, 'tasks', task.id, 'complete')).status).toBe(200);
  await inbox(app).flush();

  const now = async (id: string) =>
    (await send(lead, 'GET', `/tickets/${id}`)).body.data;
  expect((await now(waitingTicket.id)).substatus?.id).toBe(
    await substatusId(app, 'inProgress'),
  );
  expect(await actions(lead, waitingTicket.id)).toContain('taskReturned');
  expect((await now(working.id)).substatus?.id).not.toBe(waitingInternal);
  expect(await actions(lead, working.id)).not.toContain('taskReturned');
  expect((await now(finished.id)).status).toBe('done');
  const told = await noticesOf(app, agent.user.id, 'ticketTaskCompleted');
  // Recorded in the same instant: compare without their order.
  expect(told).toHaveLength(2);
  expect(told.map((row) => [row.subjectId, parsed(row.data).resumed])).toEqual(
    expect.arrayContaining([
      [waitingTicket.id, true],
      [working.id, false],
    ]),
  );
  expect(parsed(told[0]!.data)).toMatchObject({
    task: { id: task.id, title: '寄出备件' },
    actor: { id: lead.user.id },
  });

  // Switched off: nothing moves, nobody is told.
  const group = (
    await send(lead, 'GET', '/workflows/tickets')
  ).body.data.parameterGroups.find((g: Body) => g.key === 'taskReturn');
  expect(
    (
      await send(lead, 'PUT', '/workflows/tickets/parameters/taskReturn', {
        revision: group.revision,
        requestId: randomUUID(),
        values: { taskReturnEnabled: false },
      })
    ).status,
  ).toBe(200);
  const again = await ticketFor(lead, w, { ownerId: agent.user.id });
  await fire(agent, 'tickets', again.id, 'changePendingSubstatus', {
    substatusId: waitingInternal,
  });
  const second = (
    await send(lead, 'POST', '/tasks', {
      title: '再寄一次',
      ownerId: lead.user.id,
      ticketIds: [again.id],
    })
  ).body.data;
  await fire(lead, 'tasks', second.id, 'complete');
  await inbox(app).flush();
  expect((await now(again.id)).substatus?.id).toBe(waitingInternal);
  expect(
    (await noticesOf(app, agent.user.id, 'ticketTaskCompleted')).filter(
      (row) => row.subjectId === again.id,
    ),
  ).toEqual([]);
  await send(lead, 'PUT', '/workflows/tickets/parameters/taskReturn', {
    revision: group.revision + 1,
    requestId: randomUUID(),
    values: { taskReturnEnabled: true },
  });
});

test('the reminder settings: one versioned record read by the sweep and by every term status', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  const { agent, lead, company } = w;
  expect((await send(agent, 'GET', '/supportSettings/reminders')).status).toBe(
    403,
  );
  const initial = (await send(lead, 'GET', '/supportSettings/reminders')).body
    .data;
  expect(initial).toEqual({
    key: 'reminders',
    values: {
      serviceExpiringDays: 30,
      slaRemindersEnabled: true,
      taskDueSoonEnabled: true,
      taskDueSoonHours: 24,
    },
    version: 0,
    updatedAt: null,
    updatedBy: null,
  });
  const put = (version: number, values: Body) =>
    send(lead, 'PUT', '/supportSettings/reminders', { version, values });
  expect(
    (await put(0, { ...initial.values, serviceExpiringDays: 0 })).status,
  ).toBe(400);
  expect(
    (
      await put(0, {
        ...initial.values,
        serviceExpiringDays: 10,
        taskDueSoonHours: 2,
      })
    ).body.data,
  ).toMatchObject({ version: 1, updatedBy: { id: lead.user.id } });
  expect((await put(0, initial.values)).status).toBe(409);

  // A service ending in 20 days is active with a 10-day window, and nobody is told.
  const today = localDate();
  const term = (
    await send(lead, 'POST', `/companies/${company.id}/services`, {
      serviceId: 'service-standard',
      startDate: addDays(today, -100),
      endDate: addDays(today, 20),
    })
  ).body.data;
  expect(term.status).toBe('active');
  // A task due in 3 hours is not due soon with a 2-hour lead time.
  const task = (
    await send(lead, 'POST', '/tasks', {
      title: '准备材料',
      ownerId: agent.user.id,
      dueAt: new Date(Date.now() + 3 * 3600_000).toISOString(),
    })
  ).body.data;
  await inbox(app).remind();
  expect(await noticesOf(app, lead.user.id, 'serviceExpiring')).toEqual([]);
  expect(await noticesOf(app, agent.user.id, 'taskDueSoon')).toEqual([]);

  // Wider windows: both are told; the term status follows the same setting.
  await put(1, {
    ...initial.values,
    serviceExpiringDays: 30,
    taskDueSoonHours: 4,
  });
  const services = (
    await send(lead, 'GET', `/companies/${company.id}/services`)
  ).body.data as Body[];
  expect(services.find((row) => row.id === term.id)!.status).toBe('expiring');
  await inbox(app).remind();
  expect(await noticesOf(app, lead.user.id, 'serviceExpiring')).toHaveLength(1);
  expect(
    (await noticesOf(app, agent.user.id, 'taskDueSoon')).map(
      (row) => row.subjectId,
    ),
  ).toEqual([task.id]);

  // Switched off: no SLA or due-soon reminders.
  await put(2, {
    ...initial.values,
    slaRemindersEnabled: false,
    taskDueSoonEnabled: false,
  });
  await send(lead, 'POST', '/tasks', {
    title: '又一个',
    ownerId: agent.user.id,
    dueAt: new Date(Date.now() + 3600_000).toISOString(),
  });
  const ticket = await ticketFor(lead, w, { ownerId: agent.user.id });
  const due = new Date(
    (await send(agent, 'GET', `/tickets/${ticket.id}`)).body.data.sla.timers
      .firstResponse.dueAt,
  ).getTime();
  const result = await inbox(app).remind(new Date(due + 60_000));
  expect(result).toMatchObject({
    slaWarnings: 0,
    slaBreaches: 0,
    tasksDueSoon: 0,
  });

  // Every save is kept: who, when, what it replaced.
  const history = (
    await send(lead, 'GET', '/supportSettings/reminders/history')
  ).body.data as Body[];
  expect(history.map((row) => row.version)).toEqual([3, 2, 1]);
  expect(history[2]).toMatchObject({
    previous: null,
    actor: { id: lead.user.id },
    values: { serviceExpiringDays: 10 },
  });
  expect(history[1]!.previous).toMatchObject({ serviceExpiringDays: 10 });
});

test('the ticket workflow brings its enabled sub-statuses for the diagram, and only it', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  const { agent, lead } = w;
  expect((await send(agent, 'GET', '/workflows/tickets')).status).toBe(403);
  const { substatuses } = (await send(lead, 'GET', '/workflows/tickets')).body
    .data as { substatuses: Body[] };
  const keysOf = (status: string) =>
    substatuses.filter((row) => row.status === status).map((row) => row.key);
  expect(keysOf('paused')).toEqual(['waitingCustomer', 'scheduled']);
  expect(keysOf('pending')).toEqual(
    expect.arrayContaining(['new', 'inProgress', 'waitingInternal']),
  );
  // The flow diagram draws its lines to each group's default status.
  expect(
    substatuses.filter((row) => row.isDefault).map((row) => row.key),
  ).toEqual(expect.arrayContaining(['new', 'waitingCustomer', 'resolved']));

  await db(app)
    .query.updateTable('ticketSubstatuses')
    .set({ enabled: false })
    .where('key', '=', 'scheduled')
    .execute();
  const after = (await send(lead, 'GET', '/workflows/tickets')).body.data as {
    substatuses: Body[];
  };
  expect(
    after.substatuses
      .filter((row) => row.status === 'paused')
      .map((row) => row.key),
  ).toEqual(['waitingCustomer']);

  const tasks = (await send(lead, 'GET', '/workflows/tasks')).body.data as Body;
  expect(tasks).not.toHaveProperty('substatuses');
});

test('the presets overview answers every preset in one read', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  const { agent, lead } = w;
  expect((await send(agent, 'GET', '/workflows/presets')).status).toBe(403);
  const presets = (await send(lead, 'GET', '/workflows/presets')).body
    .data as Body[];
  expect(presets.map((preset) => preset.key)).toEqual([
    'autoAssignment',
    'waitingCustomer',
    'taskReturn',
    'reopening',
    'serviceExpiring',
    'slaReminders',
    'taskDueSoon',
    'portalImpact',
  ]);
  expect(presets.find((p) => p.key === 'portalImpact')).toMatchObject({
    enabled: null,
    source: {
      kind: 'setting',
      key: 'portalImpact',
      version: 0,
      values: {
        unsure: 'normal',
        self: 'normal',
        team: 'high',
        business: 'urgent',
      },
    },
    can: { update: true },
  });
  expect(presets.find((p) => p.key === 'waitingCustomer')).toMatchObject({
    enabled: true,
    summary: { remindAfterDays: 3, closeAfterDays: 7 },
    source: {
      kind: 'lifecycleGroup',
      workflow: 'tickets',
      group: 'waitingCustomer',
    },
    can: { update: true },
  });
  expect(presets.find((p) => p.key === 'autoAssignment')).toMatchObject({
    enabled: true,
    summary: { ruleCount: 0 },
    source: { kind: 'setting', key: 'assignment', version: 0 },
    can: { update: true },
  });
  expect(presets.find((p) => p.key === 'taskDueSoon')).toMatchObject({
    enabled: true,
    summary: { taskDueSoonHours: 24 },
    source: { kind: 'setting', key: 'reminders' },
  });
});

test('the seed lets supervisors, and only them, manage the assignment rules', async ({
  connection,
}) => {
  const rows = await connection.query
    .selectFrom('authorizationPermissionSets')
    .select(['key', 'grants'])
    .where('key', 'in', ['support-agent', 'support-supervisor'])
    .execute();
  const grants = Object.fromEntries(
    rows.map((row) => [String(row.key), JSON.stringify(parsed(row.grants))]),
  );
  expect(grants['support-supervisor']).toContain('support.assignmentRules');
  expect(grants['support-agent']).not.toContain('support.assignmentRules');
});

test('the rule editor reads tags and services with the rules settings item alone', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  const { admin } = w;
  const created = await send(admin, 'POST', '/authorization/permissionSets', {
    key: 'assignment-rule-editor',
    title: 'Assignment rule editor',
    grants: [
      {
        resource: { type: 'settings', id: 'support.assignmentRules' },
        actions: [{ action: 'read' }, { action: 'update' }],
      },
    ],
  });
  expect(created.status).toBe(201);
  const editor = await person(testApp, admin, 'ruleeditor', [
    'assignment-rule-editor',
  ]);
  const nobody = await person(testApp, admin, 'rulenobody', []);
  // No ticket permission at all, yet the editor's choices load.
  expect((await send(editor, 'GET', '/tickets')).status).toBe(403);
  const options = await send(editor, 'GET', '/ticketOptions');
  expect(options.status).toBe(200);
  expect(Array.isArray(options.body.data.tags)).toBe(true);
  const services = await send(editor, 'GET', '/ticketOptions/services');
  expect(services.status).toBe(200);
  expect(services.body.data).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: 'service-standard', enabled: true }),
    ]),
  );
  expect((await send(editor, 'GET', '/assignmentRules')).status).toBe(200);
  // Other ticket options stay with the tickets permission; nobody reads any of it.
  expect((await send(editor, 'GET', '/ticketOptions/companies')).status).toBe(
    403,
  );
  for (const path of ['/ticketOptions', '/ticketOptions/services'])
    expect((await send(nobody, 'GET', path)).status).toBe(403);
});
