import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { expect } from 'vitest';

import { resourceGrant } from '../helpers/support-grants.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';
import { lifecycleRuntimeToken } from '../../server/providers/lifecycles.js';
import { tasksResource } from '../../server/support/resources.js';
import { createTask } from '../../server/support/tasks.js';

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    // The example service catalog: tickets need a default service.
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

type Session = Awaited<ReturnType<typeof signIn>>;
type Body = Record<string, any>;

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

/** A request without an operation key or a valid body: permission is still judged first. */
async function bare(session: Session, method: string, path: string) {
  const response = await session.fetch(path, {
    method,
    headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    body: '{}',
  });
  return response.status;
}

async function person(
  testApp: Parameters<typeof signIn>[0],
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

const fire = (
  session: Session,
  taskId: string,
  transition: string,
  expectVersion?: number,
) =>
  send(session, 'POST', `/lifecycles/tasks/${taskId}/fire`, {
    transition,
    input: {},
    requestId: randomUUID(),
    ...(expectVersion === undefined ? {} : { expectVersion }),
  });

const actions = async (session: Session, path: string) =>
  ((await send(session, 'GET', path)).body.data as Body[]).map(
    (entry) => entry.action as string | null,
  );

let worlds = 0;

/** People, a customer and a ticket of their own: one application serves the whole file. */
async function world(testApp: Parameters<typeof signIn>[0]) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, `agent${n}`, ['support-agent']);
  const other = await person(testApp, admin, `other${n}`, ['support-agent']);
  const third = await person(testApp, admin, `third${n}`, ['support-agent']);
  const lead = await person(testApp, admin, `lead${n}`, ['support-supervisor']);
  const nobody = await person(testApp, admin, `nobody${n}`, []);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `客户${n}`,
      ownerId: lead.user.id,
    })
  ).body.data;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: '韩梅梅',
      companyId: company.id,
    })
  ).body.data;
  const ticket = (
    await send(agent, 'POST', '/tickets', {
      title: '系统报错',
      companyId: company.id,
      contactId: contact.id,
      ownerId: agent.user.id,
    })
  ).body.data;
  const leadTicket = (
    await send(lead, 'POST', '/tickets', {
      title: '主管的工单',
      companyId: company.id,
      contactId: contact.id,
      ownerId: lead.user.id,
    })
  ).body.data;
  return {
    agent,
    other,
    third,
    lead,
    nobody,
    company,
    ticket,
    leadTicket,
  };
}

test('declares every route and asks for a session', async ({
  app,
  request,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  expect((await request('/tasks', { method: 'POST' })).status).toBe(401);
  for (const path of [
    '/tasks',
    '/tasks/x',
    '/tasks/x/entries',
    '/taskOptions',
    '/tickets/x/tasks',
    '/lifecycles/tasks/lifecycle',
    '/lifecycles/tasks/x',
  ])
    expect({ path, status: (await request(path)).status }).toEqual({
      path,
      status: 401,
    });
});

test('creating a task refuses a merged ticket even without the route precheck', async ({
  app,
  testApp,
}) => {
  const { lead, ticket, leadTicket } = await world(testApp);
  const merge = await send(lead, 'POST', `/tickets/${ticket.id}/merge`, {
    targetId: leadTicket.id,
  });
  expect(merge.status).toBe(200);
  const database = app.container.resolve(databaseManagerToken);
  const runtime = app.container.resolve(lifecycleRuntimeToken);
  const input = {
    title: 'Follow up on both tickets',
    description: null,
    ownerId: lead.user.id,
    dueAt: null,
    ticketIds: [leadTicket.id, ticket.id],
  };
  await expect(
    database.transaction((transaction) =>
      createTask(transaction, runtime, input, lead.user.id),
    ),
  ).rejects.toMatchObject({ reason: 'TICKET_MERGED' });
  expect(
    await database
      .repository('tasks')
      .exists({ filter: { title: input.title } }),
  ).toBe(false);
});

test('a task is created from a ticket, and handled by its owner and creator only', async ({
  testApp,
}) => {
  const { agent, other, third, lead, nobody, ticket } = await world(testApp);
  const input = {
    title: '回访客户',
    description: '确认问题已解决。',
    ownerId: other.user.id,
    dueAt: new Date(Date.now() + 86_400_000).toISOString(),
    ticketIds: [ticket.id],
  };
  expect((await send(nobody, 'GET', '/tasks')).status).toBe(403);
  expect((await send(nobody, 'POST', '/tasks', input)).status).toBe(403);
  // Who a new issue goes to on a platform is for those who may create tasks, signed in.
  const assignees = '/taskExternalAssignees?platform=github&repo=noco/app';
  expect((await send(nobody, 'GET', assignees)).status).toBe(403);
  expect((await testApp.request(assignees)).status).toBe(401);
  expect((await send(agent, 'GET', assignees)).body.data).toEqual([]);
  expect(
    (await send(agent, 'POST', '/tasks', { ...input, ownerId: 'nobody' })).body
      .error.reason,
  ).toBe('OWNER_INVALID');
  // Linking needs `handle` on the ticket too, which every agent holds on every ticket; a ticket that is not there is
  // refused by name.
  expect(
    (
      await send(agent, 'POST', '/tasks', {
        ...input,
        ticketIds: ['no-such-ticket'],
      })
    ).body.error,
  ).toMatchObject({
    reason: 'TICKET_INVALID',
    metadata: { ticketIds: ['no-such-ticket'] },
  });

  // Held as a ticket's subject and description are: 160 characters, 6000 in what it says.
  expect(
    (await send(agent, 'POST', '/tasks', { ...input, title: '长'.repeat(161) }))
      .status,
  ).toBe(400);
  expect(
    (
      await send(agent, 'POST', '/tasks', {
        ...input,
        description: '长'.repeat(6001),
      })
    ).status,
  ).toBe(400);

  const key = operationKey();
  const created = await send(agent, 'POST', '/tasks', input, key);
  expect(created.status).toBe(201);
  const task = created.body.data;
  expect(task).toMatchObject({
    title: '回访客户',
    status: 'todo',
    ownerId: other.user.id,
    owner: { id: other.user.id },
    createdById: agent.user.id,
    overdue: false,
    ticketCount: 1,
    tickets: [{ id: ticket.id, number: ticket.number, status: 'open' }],
    version: 1,
    can: { handle: true, delete: false },
  });
  expect(task.available.map((t: Body) => t.name)).toEqual(['complete']);
  expect((await send(agent, 'POST', '/tasks', input, key)).body.data.id).toBe(
    task.id,
  );

  // Both timelines record the link.
  expect(await actions(agent, `/tickets/${ticket.id}/entries`)).toContain(
    'taskLinked',
  );
  // And names the task by its number, which the entry does not carry.
  expect(
    (await send(agent, 'GET', `/tickets/${ticket.id}/entries`)).body.meta.refs
      .tasks,
  ).toEqual({ [task.id]: { number: task.number } });
  expect(await actions(agent, `/tasks/${task.id}/entries`)).toEqual([
    'created',
    'ticketLinked',
  ]);
  expect(
    (await send(agent, 'GET', `/tickets/${ticket.id}`)).body.data.taskCount,
  ).toBe(1);

  // The owner handles it as well; a colleague only sees it.
  expect(
    (await send(other, 'GET', `/tasks/${task.id}`)).body.data.can.handle,
  ).toBe(true);
  const seen = await send(third, 'GET', `/tasks/${task.id}`);
  expect(seen.body.data.can).toEqual({ handle: false, delete: false });
  expect(
    seen.body.data.available.every(
      (t: Body) =>
        !t.allowed &&
        t.blockers.some((b: Body) => b.code === 'TASK_HANDLE_DENIED'),
    ),
  ).toBe(true);
  expect(
    (
      await send(third, 'PATCH', `/tasks/${task.id}`, {
        version: task.version,
        title: '我来',
      })
    ).body.error.reason,
  ).toBe('TASK_HANDLE_DENIED');
  expect(
    (
      await send(third, 'POST', `/tasks/${task.id}/entries`, {
        type: 'note',
        content: '看一下',
      })
    ).status,
  ).toBe(403);
  expect((await fire(third, task.id, 'complete')).status).toBe(403);
  // Refused for permission before the missing key or the empty body is looked at.
  expect(await bare(third, 'POST', `/tasks/${task.id}/entries`)).toBe(403);
  expect(await bare(nobody, 'POST', `/tasks/${task.id}/entries`)).toBe(403);
  expect(await bare(third, 'PATCH', `/tasks/${task.id}`)).toBe(403);
  expect(await bare(third, 'POST', `/lifecycles/tasks/${task.id}/fire`)).toBe(
    403,
  );
  expect(await bare(nobody, 'POST', '/tasks')).toBe(403);
  expect((await send(agent, 'DELETE', `/tasks/${task.id}`)).status).toBe(403);

  // Whoever handles it may hand it on; a stale version is refused.
  const handedOn = await send(other, 'PATCH', `/tasks/${task.id}`, {
    version: task.version,
    ownerId: third.user.id,
    dueAt: null,
  });
  expect(handedOn.body.data).toMatchObject({
    ownerId: third.user.id,
    dueAt: null,
    version: task.version + 1,
  });
  const stale = await send(agent, 'PATCH', `/tasks/${task.id}`, {
    version: task.version,
    title: '旧版本',
  });
  expect(stale.status).toBe(409);
  expect(stale.body.error).toMatchObject({
    reason: 'RECORD_CHANGED',
    metadata: { record: { version: task.version + 1 } },
  });
  expect(await actions(agent, `/tasks/${task.id}/entries`)).toEqual([
    'created',
    'ticketLinked',
    'ownerChanged',
    'dueChanged',
  ]);

  const note = await send(third, 'POST', `/tasks/${task.id}/entries`, {
    type: 'note',
    content: '已电话联系',
  });
  expect(note.status).toBe(201);
  expect(note.body.data.entries).toMatchObject([
    { type: 'note', content: '已电话联系', actor: { id: third.user.id } },
  ]);
  expect((await send(lead, 'GET', `/tasks?view=mine`)).body.meta.total).toBe(0);
  expect(
    (await send(third, 'GET', `/tasks?view=mine`)).body.data.map(
      (t: Body) => t.id,
    ),
  ).toEqual([task.id]);
});

test('status changes are told to every linked ticket', async ({ testApp }) => {
  const { agent, other, ticket } = await world(testApp);
  const task = (
    await send(agent, 'POST', '/tasks', {
      title: '寄送备件',
      ownerId: other.user.id,
      ticketIds: [ticket.id],
    })
  ).body.data;

  expect((await fire(agent, task.id, 'complete', 7)).status).toBe(409);
  expect((await fire(agent, task.id, 'reopen')).body.error.reason).toBe(
    'INVALID_STATE',
  );
  const participants = async () =>
    (await send(agent, 'GET', `/tickets/${ticket.id}`)).body.data
      .participantIds;
  expect(await participants()).toEqual([]);
  const done = await fire(other, task.id, 'complete', task.version);
  expect(done.body.data).toMatchObject({ state: 'done' });
  expect(await participants()).toEqual([other.user.id]);
  expect(
    (await send(agent, 'GET', `/tasks/${task.id}`)).body.data.completedAt,
  ).not.toBeNull();
  expect((await fire(other, task.id, 'reopen')).status).toBe(200);
  expect(await participants()).toEqual([other.user.id]);

  const entries = (await send(agent, 'GET', `/tickets/${ticket.id}/entries`))
    .body.data as Body[];
  const changes = entries
    .filter((entry) => entry.action === 'taskStatusChanged')
    .map((entry) => entry.changes);
  expect(changes).toEqual([
    [
      { field: 'taskId', from: task.id, to: task.id },
      { field: 'taskTitle', from: '寄送备件', to: '寄送备件' },
      { field: 'status', from: 'todo', to: 'done' },
    ],
    expect.arrayContaining([{ field: 'status', from: 'done', to: 'todo' }]),
  ]);
  expect(await actions(agent, `/tasks/${task.id}/entries`)).toEqual([
    'created',
    'ticketLinked',
    'statusChanged',
    'statusChanged',
  ]);
  // No such state any more.
  expect(
    (await send(agent, 'GET', '/tasks?status=cancelled&view=mine')).status,
  ).toBe(400);
});

test('a ticket lists its tasks a batch at a time, the last linked first, ticked off or not', async ({
  testApp,
}) => {
  const { agent, ticket } = await world(testApp);
  const make = async (title: string) =>
    (
      await send(agent, 'POST', '/tasks', {
        title,
        ownerId: agent.user.id,
        ticketIds: [ticket.id],
      })
    ).body.data as Body;
  const pause = () => new Promise((resolve) => setTimeout(resolve, 5));
  const first = await make('第一项');
  await pause();
  const second = await make('第二项');
  await pause();
  const third = await make('第三项');
  const order = async () =>
    (await send(agent, 'GET', `/tickets/${ticket.id}/tasks`)).body.data.map(
      (t: Body) => t.id,
    );
  expect(await order()).toEqual([third.id, second.id, first.id]);
  expect((await fire(agent, second.id, 'complete')).status).toBe(200);
  expect(await order()).toEqual([third.id, second.id, first.id]);
  const batch = await send(agent, 'GET', `/tickets/${ticket.id}/tasks?limit=2`);
  expect(batch.body.data.map((t: Body) => t.id)).toEqual([third.id, second.id]);
  expect(batch.body.meta.total).toBe(3);
});

test('tasks are linked to and unlinked from tickets, and a deleted task is remembered by title', async ({
  testApp,
}) => {
  const { agent, lead, company, ticket } = await world(testApp);
  const leadTask = (
    await send(lead, 'POST', '/tasks', {
      title: '协调研发',
      ownerId: lead.user.id,
      dueAt: new Date(Date.now() - 3_600_000).toISOString(),
    })
  ).body.data;
  expect(leadTask.overdue).toBe(true);
  const own = (
    await send(agent, 'POST', '/tasks', {
      title: '整理日志',
      ownerId: agent.user.id,
    })
  ).body.data;

  // The agent may not link a task they do not handle.
  expect(
    (await send(agent, 'PUT', `/tickets/${ticket.id}/tasks/${leadTask.id}`))
      .body.error.reason,
  ).toBe('TASK_HANDLE_DENIED');
  const options = await send(
    agent,
    'GET',
    `/taskOptions?excludeTicketId=${ticket.id}`,
  );
  expect(options.body.data.map((t: Body) => t.id)).toEqual([own.id]);

  for (const task of [leadTask, own]) {
    const session = task === own ? agent : lead;
    const linked = await send(
      session,
      'PUT',
      `/tickets/${ticket.id}/tasks/${task.id}`,
    );
    expect(linked.status).toBe(200);
    expect(linked.body.data.tickets).toMatchObject([{ id: ticket.id }]);
  }
  // Linking again changes nothing.
  await send(agent, 'PUT', `/tickets/${ticket.id}/tasks/${own.id}`);
  const listed = await send(agent, 'GET', `/tickets/${ticket.id}/tasks`);
  // Only the agent's own task can be unlinked by them.
  expect(listed.body.data.map((t: Body) => [t.id, t.canUnlink])).toHaveLength(
    2,
  );
  expect(listed.body.data.map((t: Body) => [t.id, t.canUnlink])).toEqual(
    expect.arrayContaining([
      [leadTask.id, false],
      [own.id, true],
    ]),
  );
  expect(await actions(agent, `/tasks/${own.id}/entries`)).toEqual([
    'created',
    'ticketLinked',
  ]);
  const linkEntries = await send(agent, 'GET', `/tasks/${own.id}/entries`);
  expect(linkEntries.body.data[1].changes).toEqual([
    { field: 'ticketId', from: null, to: ticket.id },
  ]);
  expect(linkEntries.body.meta.refs.tickets[ticket.id]).toEqual({
    id: ticket.id,
    number: ticket.number,
    title: ticket.title,
  });
  // The task page's picker offers the tickets the agent handles, without those already linked.
  const another = (
    await send(agent, 'POST', '/tickets', {
      title: '另一张工单',
      companyId: company.id,
      contactId: ticket.contact.id,
      ownerId: agent.user.id,
    })
  ).body.data;
  const pick = await send(agent, 'GET', `/taskTicketOptions?taskId=${own.id}`);
  const offered = pick.body.data.map((t: Body) => t.id);
  expect(offered).toContain(another.id);
  expect(offered).not.toContain(ticket.id);
  expect(
    (await send(agent, 'GET', `/taskTicketOptions?q=NS-${another.number}`)).body
      .data,
  ).toMatchObject([
    {
      id: another.id,
      company: { id: company.id },
      substatus: { key: 'open', status: 'open' },
    },
  ]);
  // A number found by how it begins, as it is typed, but not by what is inside it.
  const typed = String(another.number);
  const startsWith = await send(
    agent,
    'GET',
    `/taskTicketOptions?q=${typed.slice(0, 2)}`,
  );
  expect(startsWith.body.data.map((t: Body) => t.id)).toContain(another.id);
  expect(
    (await send(agent, 'GET', `/taskTicketOptions?q=9${typed}`)).body.data,
  ).toEqual([]);
  expect(
    (await send(agent, 'GET', `/tasks?companyId=${company.id}`)).body.meta
      .total,
  ).toBe(2);
  // A contact's page lists the tasks linked to the contact's tickets, and only those.
  expect(
    (await send(agent, 'GET', `/tasks?contactId=${ticket.contact.id}`)).body
      .meta.total,
  ).toBe(2);
  expect(
    (await send(agent, 'GET', '/tasks?contactId=no-such-contact')).body.meta
      .total,
  ).toBe(0);
  expect(
    (await send(agent, 'GET', `/tasks?overdue=true&ticketId=${ticket.id}`)).body
      .data,
  ).toMatchObject([{ id: leadTask.id }]);
  expect(
    (await send(agent, 'GET', `/taskOptions?excludeTicketId=${ticket.id}`)).body
      .data,
  ).toEqual([]);

  expect(
    (await send(agent, 'DELETE', `/tickets/${ticket.id}/tasks/${own.id}`))
      .status,
  ).toBe(204);
  expect(
    (await send(agent, 'DELETE', `/tickets/${ticket.id}/tasks/${own.id}`)).body
      .error.reason,
  ).toBe('LINK_NOT_FOUND');
  expect(await actions(agent, `/tasks/${own.id}/entries`)).toEqual([
    'created',
    'ticketLinked',
    'ticketUnlinked',
  ]);

  expect((await send(lead, 'DELETE', `/tasks/${leadTask.id}`)).status).toBe(
    204,
  );
  expect((await send(lead, 'GET', `/tasks/${leadTask.id}`)).status).toBe(404);
  const ticketEntries = (
    await send(agent, 'GET', `/tickets/${ticket.id}/entries`)
  ).body.data as Body[];
  expect(
    ticketEntries
      .filter((entry) => entry.action?.startsWith('task'))
      .map((entry) => [entry.action, entry.changes[1].from]),
  ).toEqual([
    ['taskLinked', null],
    ['taskLinked', null],
    ['taskUnlinked', '整理日志'],
    ['taskDeleted', '协调研发'],
  ]);
  expect(
    (await send(agent, 'GET', `/tickets/${ticket.id}`)).body.data.taskCount,
  ).toBe(0);
});

test('workflow management lists the tasks lifecycle and its executions', async ({
  testApp,
}) => {
  const { agent, lead } = await world(testApp);
  const task = (
    await send(agent, 'POST', '/tasks', {
      title: '流程任务',
      ownerId: agent.user.id,
    })
  ).body.data;
  await fire(agent, task.id, 'complete');
  const catalog = await send(lead, 'GET', '/workflows');
  expect(catalog.body.data.map((w: Body) => w.name)).toEqual([
    'tickets',
    'tasks',
    'approvals',
  ]);
  expect((await send(lead, 'GET', '/workflows/tasks')).body.data).toMatchObject(
    { name: 'tasks', parameterGroups: [] },
  );
  const executions = await send(
    lead,
    'GET',
    `/workflows/tasks/executions?q=${encodeURIComponent('流程任务')}`,
  );
  expect(executions.body.data).toMatchObject([
    {
      recordId: task.id,
      number: task.number,
      substatusId: null,
      state: 'done',
      ownerId: agent.user.id,
      owner: { id: agent.user.id, name: agent.user.name },
    },
  ]);
  const detail = await send(
    lead,
    'GET',
    `/workflows/tasks/executions/${task.id}`,
  );
  expect(
    detail.body.data.history.transitions.map((t: Body) => t.transition),
  ).toEqual(['$create', 'complete']);
});

test('the task list and the executions sort by status, and refuse an unknown sort', async ({
  testApp,
}) => {
  const { agent, lead } = await world(testApp);
  const create = async (title: string) =>
    (
      await send(agent, 'POST', '/tasks', {
        title,
        ownerId: agent.user.id,
      })
    ).body.data;
  const open = await create('排序任务甲');
  const closed = await create('排序任务乙');
  await fire(agent, closed.id, 'complete');
  const q = encodeURIComponent('排序任务');
  const ids = async (path: string) =>
    ((await send(lead, 'GET', path)).body.data as Body[]).map(
      (row) => row.id ?? row.recordId,
    );
  // Stored codes: `done` before `todo`.
  expect(await ids(`/tasks?status=all&q=${q}&sort=status&order=asc`)).toEqual([
    closed.id,
    open.id,
  ]);
  expect(await ids(`/tasks?status=all&q=${q}&sort=status&order=desc`)).toEqual([
    open.id,
    closed.id,
  ]);
  expect(
    await ids(`/workflows/tasks/executions?q=${q}&sort=status&order=asc`),
  ).toEqual([closed.id, open.id]);
  expect(
    await ids(`/workflows/tasks/executions?q=${q}&sort=status&order=desc`),
  ).toEqual([open.id, closed.id]);
  expect((await send(lead, 'GET', '/tasks?sort=title')).status).toBe(400);
  expect((await send(lead, 'GET', '/tasks?sort=owner')).status).toBe(400);
  expect(
    (await send(lead, 'GET', '/workflows/tasks/executions?sort=title')).status,
  ).toBe(400);
});

test('the task list filters by due time (past it, within a week, or none) and by integration', async ({
  testApp,
}) => {
  const { agent, lead } = await world(testApp);
  const hour = 3_600_000;
  const create = async (title: string, dueAt: string | null) =>
    (
      await send(agent, 'POST', '/tasks', {
        title,
        ownerId: agent.user.id,
        dueAt,
      })
    ).body.data;
  const late = await create(
    '到期筛选甲',
    new Date(Date.now() - hour).toISOString(),
  );
  const soon = await create(
    '到期筛选乙',
    new Date(Date.now() + 2 * 24 * hour).toISOString(),
  );
  const later = await create(
    '到期筛选丙',
    new Date(Date.now() + 10 * 24 * hour).toISOString(),
  );
  const none = await create('到期筛选丁', null);
  const soonDone = await create(
    '到期筛选戊',
    new Date(Date.now() + 24 * hour).toISOString(),
  );
  await fire(agent, soonDone.id, 'complete');
  const q = encodeURIComponent('到期筛选');
  const ids = async (due: string) =>
    (
      (await send(lead, 'GET', `/tasks?status=all&q=${q}&due=${due}`)).body
        .data as Body[]
    )
      .map((row) => row.id)
      .sort();
  expect(await ids('overdue')).toEqual([late.id]);
  // Only what is still to do, and not yet past.
  expect(await ids('week')).toEqual([soon.id]);
  expect(await ids('none')).toEqual([none.id]);
  expect(later.id).toBeTruthy();
  expect((await send(lead, 'GET', '/tasks?due=soon')).status).toBe(400);
  // Tasks of our own are found as such, and under no platform.
  const own = async (platform: string) =>
    (
      (await send(lead, 'GET', `/tasks?q=${q}&platform=${platform}`)).body
        .data as Body[]
    ).length;
  expect(await own('internal')).toBe(4);
  expect(await own('github')).toBe(0);
  expect((await send(lead, 'GET', '/tasks?platform=gitlab')).status).toBe(400);
});

test('the seed gives agents and supervisors their task grants', async ({
  connection,
}) => {
  const rows = await connection.query
    .selectFrom('authorizationPermissionSets')
    .select(['key', 'grants'])
    .where('key', 'in', ['support-agent', 'support-supervisor'])
    .execute();
  const grants = Object.fromEntries(
    rows.map((row) => {
      let stored: unknown = row.grants;
      while (typeof stored === 'string') stored = JSON.parse(stored);
      return [String(row.key), stored];
    }),
  );
  const all = 'allRecords';
  const page = {
    resource: { type: 'page', id: 'support.tasks' },
    actions: [{ action: 'access' }],
  };
  expect(grants['support-agent']).toEqual(
    expect.arrayContaining([
      page,
      resourceGrant(tasksResource, {
        view: { tasks: all },
        create: {},
        handle: { tasks: 'support.tasksInvolved' },
      }),
    ]),
  );
  expect(grants['support-supervisor']).toEqual(
    expect.arrayContaining([
      page,
      resourceGrant(tasksResource, {
        view: { tasks: all },
        create: {},
        handle: { tasks: all },
        delete: { tasks: all },
      }),
    ]),
  );
});

test('a task takes the next number, and is found by it', async ({
  testApp,
}) => {
  const { agent, other } = await world(testApp);
  const create = async (title: string) =>
    (
      await send(agent, 'POST', '/tasks', {
        title,
        ownerId: other.user.id,
        ticketIds: [],
      })
    ).body.data;
  const first = await create('First');
  const second = await create('Second');
  expect(second.number).toBe(first.number + 1);

  const found = async (q: string) =>
    (
      await send(agent, 'GET', `/tasks?status=all&q=${encodeURIComponent(q)}`)
    ).body.data.map((row: Body) => row.id);
  expect(await found(`T-${second.number}`)).toEqual([second.id]);
  expect(await found(`t-${second.number}`)).toEqual([second.id]);
  expect(await found(String(second.number))).toEqual([second.id]);
  // The words of a title are still found.
  expect(await found('First')).toEqual([first.id]);
  // Linking a task: found by its number too.
  expect(
    (
      await send(agent, 'GET', `/taskOptions?q=T-${first.number}`)
    ).body.data.map((row: Body) => row.number),
  ).toEqual([first.number]);
});
