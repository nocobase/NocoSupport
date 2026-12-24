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
import { databaseManagerToken } from '@nocobase/db';
import { expect, vi } from 'vitest';

import renameMigration from '../../database/main/migrations/202611050003_rename_ticket_pending_to_open.js';
import { lifecycleSweepToken } from '../../server/providers/lifecycles.js';
import { changes } from '../../server/providers/support-live.js';
import { resourceGrant } from '../helpers/support-grants.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';
import { ticketsResource } from '../../server/support/resources.js';
import * as tickets from '../../server/support/tickets.js';
import { appendEntry } from '../../server/support/tickets.js';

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
  ticketId: string,
  transition: string,
  input: Body = {},
  expectVersion?: number,
) =>
  send(session, 'POST', `/lifecycles/tickets/${ticketId}/fire`, {
    transition,
    input,
    requestId: randomUUID(),
    ...(expectVersion === undefined ? {} : { expectVersion }),
  });

let worlds = 0;

/** People and a customer of their own: one application serves the whole file. */
async function world(testApp: Parameters<typeof signIn>[0]) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, `agent${n}`, ['support-agent']);
  const other = await person(testApp, admin, `other${n}`, ['support-agent']);
  const lead = await person(testApp, admin, `lead${n}`, ['support-supervisor']);
  const nobody = await person(testApp, admin, `nobody${n}`, []);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: '远山科技',
      ownerId: lead.user.id,
    })
  ).body.data;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: '李雷',
      companyId: company.id,
    })
  ).body.data;
  return { admin, agent, other, lead, nobody, company, contact };
}

test('declares every route and asks for a session', async ({
  app,
  testApp,
  request,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  const document = await testApp.application.container
    .resolve(apiDocsToken)
    .getDocument();
  expect(findApiDocumentSchemaProblems(document)).toEqual([]);
  for (const path of [
    '/tickets',
    '/tickets/x',
    '/tickets/x/entries',
    '/ticketOptions',
    '/ticketOptions/companies',
    '/tags',
    '/workflows',
    '/lifecycles/tickets/lifecycle',
    '/lifecycles/tickets/x',
  ])
    expect({ path, status: (await request(path)).status }).toEqual({
      path,
      status: 401,
    });
});

test('creating a ticket checks its customer, owner and operation key', async ({
  testApp,
}) => {
  const { agent, lead, nobody, company, contact } = await world(testApp);
  const input = {
    title: '无法登录',
    description: '客户说登录页一直转圈。',
    companyId: company.id,
    contactId: contact.id,
    ownerId: agent.user.id,
  };
  expect((await send(nobody, 'GET', '/tickets')).status).toBe(403);
  expect((await send(nobody, 'POST', '/tickets', input)).status).toBe(403);
  expect(await bare(nobody, 'POST', '/tickets')).toBe(403);

  const key = operationKey();
  const created = await send(agent, 'POST', '/tickets', input, key);
  expect(created.status).toBe(201);
  expect(created.body.data).toMatchObject({
    number: 1,
    status: 'open',
    substatus: { key: 'open' },
    priority: 'normal',
    source: 'manual',
    ownerId: agent.user.id,
    service: { id: 'service-standard', isDefault: true },
    version: 1,
    can: { handle: true, assign: false },
    sla: { status: 'ok' },
  });
  expect(created.body.data.available.map((t: Body) => t.name).sort()).toEqual([
    'changeOpenSubstatus',
    'complete',
    'pause',
  ]);
  // The same key answers the same ticket; another key makes another.
  const replay = await send(agent, 'POST', '/tickets', input, key);
  expect(replay.body.data.id).toBe(created.body.data.id);
  expect(
    (await send(agent, 'POST', '/tickets', { ...input, title: '换了' }, key))
      .body.error.reason,
  ).toBe('OPERATION_CONFLICT');
  expect((await send(agent, 'POST', '/tickets', input)).body.data.number).toBe(
    2,
  );

  expect(
    (
      await send(agent, 'POST', '/tickets', {
        ...input,
        ownerId: lead.user.id,
      })
    ).body.error.reason,
  ).toBe('OWNER_INVALID');
  const other = (
    await send(lead, 'POST', '/companies', {
      name: '北辰制造',
      ownerId: lead.user.id,
    })
  ).body.data;
  expect(
    (
      await send(agent, 'POST', '/tickets', {
        ...input,
        companyId: other.id,
      })
    ).body.error.reason,
  ).toBe('CONTACT_INVALID');
  await send(lead, 'PATCH', `/companies/${other.id}`, {
    version: other.version,
    status: 'inactive',
  });
  expect(
    (
      await send(agent, 'POST', '/tickets', {
        ...input,
        companyId: other.id,
      })
    ).body.error.reason,
  ).toBe('COMPANY_INACTIVE');
  expect(
    (await send(lead, 'POST', '/tickets', { ...input, ownerId: agent.user.id }))
      .status,
  ).toBe(201);

  // The timeline starts with the creation.
  const entries = await send(
    agent,
    'GET',
    `/tickets/${created.body.data.id}/entries`,
  );
  expect(entries.body.data).toMatchObject([
    { type: 'activity', action: 'created', actorId: agent.user.id },
  ]);
  expect(entries.body.meta.refs.users[agent.user.id]).toEqual({
    name: agent.user.name,
  });

  // A company or contact with tickets cannot be deleted.
  expect(
    (await send(lead, 'DELETE', `/contacts/${contact.id}`)).body.error.reason,
  ).toBe('CONTACT_IN_USE');
  const detail = await send(lead, 'GET', `/companies/${company.id}`);
  expect(detail.body.data.ticketCount).toBe(3);
});

test('every agent handles every ticket, and who works on one they do not own takes part in it', async ({
  testApp,
}) => {
  const { agent, other, lead, nobody, company, contact } = await world(testApp);
  const ticket = (
    await send(agent, 'POST', '/tickets', {
      title: '打印机卡纸',
      companyId: company.id,
      contactId: contact.id,
      ownerId: agent.user.id,
    })
  ).body.data;
  const id = ticket.id as string;
  const participants = async () =>
    (await send(lead, 'GET', `/tickets/${id}`)).body.data.participantIds;
  // The owner works on it: still its owner only.
  expect(ticket.participantIds).toEqual([]);

  // Another agent may work on it too, and does.
  const seen = await send(other, 'GET', `/tickets/${id}`);
  expect(seen.body.data.can).toEqual({
    handle: true,
    assign: false,
    claim: false,
    delete: false,
  });
  // Who may only read tickets may not.
  const read = await send(nobody, 'GET', `/tickets/${id}`);
  if (read.status === 200) {
    expect(read.body.data.can.handle).toBe(false);
    expect(
      (
        await send(nobody, 'POST', `/tickets/${id}/entries`, {
          type: 'note',
          content: '我来看看',
        })
      ).status,
    ).toBe(403);
  }
  // Changing the owner needs `assign`, which agents do not hold.
  expect(
    (
      await send(agent, 'PATCH', `/tickets/${id}`, {
        version: ticket.version,
        ownerId: other.user.id,
      })
    ).body.error.reason,
  ).toBe('TICKET_ASSIGN_DENIED');
  expect(
    (
      await send(other, 'POST', `/tickets/${id}/entries`, {
        type: 'note',
        content: '我来看看',
      })
    ).status,
  ).toBe(201);
  // Working on it made them take part, once however often they do.
  expect(await participants()).toEqual([other.user.id]);
  expect(
    (
      await send(other, 'POST', `/tickets/${id}/entries`, {
        type: 'note',
        content: '再补一句',
      })
    ).status,
  ).toBe(201);
  expect(await participants()).toEqual([other.user.id]);
  const mine = await send(other, 'GET', '/tickets?view=mine');
  expect(mine.body.data.map((t: Body) => t.id)).toEqual([id]);
  expect(
    (await send(other, 'GET', '/tickets?view=mine&role=owner')).body.meta.total,
  ).toBe(0);
  // Another view, narrowed to the caller's own, and to how the caller is on them.
  const ownOfAll = await send(other, 'GET', '/tickets?view=all&mine=true');
  expect(ownOfAll.body.data.map((t: Body) => t.id)).toEqual([id]);
  expect(
    (await send(other, 'GET', '/tickets?view=all&mine=true&role=owner')).body
      .meta.total,
  ).toBe(0);

  // The role narrows any view, and on one's own tickets the owner does too.
  expect(
    (
      await send(other, 'GET', '/tickets?view=all&role=participant')
    ).body.data.map((t: Body) => t.id),
  ).toEqual([id]);
  expect(
    (await send(other, 'GET', '/tickets?view=all&role=owner')).body.meta.total,
  ).toBe(0);
  expect(
    (await send(other, 'GET', `/tickets?view=mine&ownerId=${other.user.id}`))
      .body.meta.total,
  ).toBe(0);

  // Changing who takes part is no work on the ticket: the supervisor who does it does not take part.
  const before = (await send(lead, 'GET', `/tickets/${id}`)).body.data;
  const added = await send(lead, 'PATCH', `/tickets/${id}`, {
    version: before.version,
    participantIds: [other.user.id, nobody.user.id],
  });
  expect(added.status).toBe(200);
  expect(added.body.data.participantIds.sort()).toEqual(
    [other.user.id, nobody.user.id].sort(),
  );

  // A stale version is refused with the ticket as it is now.
  const stale = await send(agent, 'PATCH', `/tickets/${id}`, {
    version: ticket.version,
    title: '新标题',
  });
  // The note moved the version on too: entries and edits must not race transitions.
  const latest = (await send(agent, 'GET', `/tickets/${id}`)).body.data;
  expect(stale.status).toBe(409);
  expect(stale.body.error).toMatchObject({
    reason: 'RECORD_CHANGED',
    metadata: { record: { version: latest.version } },
  });
  const reassigned = await send(lead, 'PATCH', `/tickets/${id}`, {
    version: latest.version,
    ownerId: other.user.id,
    tagIds: [],
  });
  expect(reassigned.body.data.ownerId).toBe(other.user.id);
  // A participant made its owner is its owner only; the supervisor who did it does not take part.
  expect(reassigned.body.data.participantIds).toEqual([nobody.user.id]);
  const actions = (
    await send(lead, 'GET', `/tickets/${id}/entries`)
  ).body.data.map((entry: Body) => entry.action);
  expect(actions).toEqual(
    expect.arrayContaining(['created', 'participantsChanged', 'assigned']),
  );
});

test('a losing ticket edit returns the latest record without touching tags or participants', async ({
  testApp,
}) => {
  const { lead, other, company, contact } = await world(testApp);
  const tag = (
    await send(lead, 'POST', '/tags', { name: 'Concurrent', color: 'red' })
  ).body.data;
  const ticket = (
    await send(lead, 'POST', '/tickets', {
      title: 'Original',
      companyId: company.id,
      contactId: contact.id,
      ownerId: lead.user.id,
    })
  ).body.data;
  const path = `/tickets/${ticket.id}`;
  const saved = await send(lead, 'PATCH', path, {
    version: ticket.version,
    tagIds: [tag.id],
    participantIds: [other.user.id],
  });
  expect(saved.status).toBe(200);
  const version = saved.body.data.version;
  const relations = { tags: [{ id: tag.id }], participantIds: [other.user.id] };
  expect(saved.body.data).toMatchObject(relations);

  // Interleave a competing save after validation. SQLite has one writer, so force a version miss there.
  const update = tickets.updateTicketIf;
  let winner = saved.body.data;
  let beforeUpdate;
  const spy = vi
    .spyOn(tickets, 'updateTicketIf')
    .mockImplementationOnce(async (tx, id, expected, values) => {
      beforeUpdate = {
        tags: await tx.query
          .selectFrom('ticketTags')
          .select('tagId')
          .where('ticketId', '=', id)
          .execute(),
        participants: await tx.query
          .selectFrom('ticketParticipants')
          .select('userId')
          .where('ticketId', '=', id)
          .execute(),
      };
      if (tx.dialect === 'sqlite') return update(tx, id, expected + 1, values);
      winner = (await send(lead, 'PATCH', path, { version, title: 'Winner' }))
        .body.data;
      return update(tx, id, expected, values);
    });
  try {
    const lost = await send(lead, 'PATCH', path, {
      version,
      title: 'Loser',
      tagIds: [],
      participantIds: [],
    });
    expect(lost.status).toBe(409);
    expect(beforeUpdate).toEqual({
      tags: [{ tagId: tag.id }],
      participants: [{ userId: other.user.id }],
    });
    const latest = {
      ...relations,
      title: winner.title,
      version: winner.version,
    };
    expect(lost.body.error).toMatchObject({
      reason: 'RECORD_CHANGED',
      metadata: { record: latest },
    });
    expect((await send(lead, 'GET', path)).body.data).toMatchObject(latest);
  } finally {
    spy.mockRestore();
  }
});

test('anyone who handles tickets may claim one nobody owns, and only that', async ({
  testApp,
  request,
}) => {
  const { lead, agent, other, nobody, company, contact } = await world(testApp);
  const created = await send(lead, 'POST', '/tickets', {
    title: '没人负责',
    companyId: company.id,
    contactId: contact.id,
  });
  const ticket = created.body.data;
  expect(ticket.ownerId).toBeNull();
  const id = ticket.id;
  const claim = (session: typeof agent, version = ticket.version) =>
    send(session, 'POST', `/tickets/${id}/claim`, { version });

  // Unowned: the agent may take it, and may work on it before.
  const read = (await send(agent, 'GET', `/tickets/${id}`)).body.data;
  expect(read.can).toEqual({
    handle: true,
    assign: false,
    delete: false,
    claim: true,
  });
  expect(
    (await request(`/tickets/${id}/claim`, { method: 'POST' })).status,
  ).toBe(401);

  // An old version moves nothing.
  expect((await claim(agent, ticket.version + 9)).status).toBe(409);
  // Who handles no tickets may not.
  expect((await claim(nobody)).status).toBe(403);

  const claimed = await claim(agent);
  expect(claimed.status).toBe(200);
  expect(claimed.body.data).toMatchObject({
    ownerId: agent.user.id,
    can: { handle: true, assign: false, claim: false },
  });
  const entries = (await send(agent, 'GET', `/tickets/${id}/entries`)).body
    .data;
  expect(entries.at(-1) ?? entries[0]).toBeDefined();
  expect(
    entries.some(
      (entry: Body) =>
        entry.action === 'assigned' && entry.actorId === agent.user.id,
    ),
  ).toBe(true);

  // Owned now: nobody else can take it, not with the version it has either.
  const taken = await claim(other, claimed.body.data.version);
  expect(taken.status).toBe(409);
  expect(taken.body.error.reason).toBe('RECORD_CHANGED');
  expect((await send(other, 'GET', `/tickets/${id}`)).body.data.can.claim).toBe(
    false,
  );
});

test('status changes go through the lifecycle with its rules', async ({
  testApp,
  connection,
}) => {
  const { agent, lead, company, contact } = await world(testApp);
  const created = (
    await send(agent, 'POST', '/tickets', {
      title: '需要回电',
      companyId: company.id,
      contactId: contact.id,
      ownerId: agent.user.id,
    })
  ).body.data;
  const id = created.id as string;
  // Created later, but never moved after its creation.
  const second = (
    await send(agent, 'POST', '/tickets', {
      title: '需要回电（二）',
      companyId: company.id,
      contactId: contact.id,
    })
  ).body.data.id as string;

  expect((await fire(agent, id, 'wake')).body.error.reason).toBe('NOT_MANUAL');
  expect((await fire(agent, id, 'pause', {}, 7)).status).toBe(409);
  const scheduled = await fire(agent, id, 'pause', {
    substatusId: 'substatus-scheduled',
  });
  expect(scheduled.status).toBe(400);
  expect(scheduled.body.error.reason).toBe('INVALID_INPUT');

  const until = new Date(Date.now() + 3_600_000).toISOString();
  const paused = await fire(
    agent,
    id,
    'pause',
    { substatusId: 'substatus-scheduled', pausedUntil: until },
    1,
  );
  expect(paused.status).toBe(200);
  expect(paused.body.data).toMatchObject({ state: 'paused', version: 2 });

  // The sweep wakes it once its time has passed.
  await connection.query
    .updateTable('tickets')
    .set({ pausedUntil: new Date(Date.now() - 60_000) })
    .where('id', '=', id)
    .execute();
  await testApp.application.container.resolve(lifecycleSweepToken).sweep();
  const woken = await send(agent, 'GET', `/tickets/${id}`);
  expect(woken.body.data).toMatchObject({
    status: 'open',
    substatus: { key: 'open' },
    pausedUntil: null,
  });

  expect((await fire(agent, id, 'complete')).status).toBe(200);
  const done = (await send(agent, 'GET', `/tickets/${id}`)).body.data;
  expect(done.reopenUntil).not.toBeNull();
  // The period limits a customer's reply; a person may reopen it at any time, tried below.
  // A supervisor widens the period in workflow management; it applies at once.
  expect((await send(agent, 'GET', '/workflows')).status).toBe(403);
  const workflows = await send(lead, 'GET', '/workflows');
  expect(workflows.body.data).toMatchObject([
    { name: 'tickets', stateCount: 3 },
    { name: 'tasks', stateCount: 2 },
  ]);
  const definition = await send(lead, 'GET', '/workflows/tickets');
  expect(definition.body.data).toMatchObject({
    can: { update: true },
    parameterGroups: [
      {
        key: 'reopening',
        revision: 0,
        origin: 'default',
        values: { reopenWithinDays: 7 },
      },
      {
        key: 'waitingCustomer',
        values: {
          waitingCustomerEnabled: true,
          remindAfterDays: 3,
          closeAfterDays: 7,
        },
      },
    ],
  });
  const save = (revision: number, days: number) =>
    send(lead, 'PUT', '/workflows/tickets/parameters/reopening', {
      revision,
      requestId: randomUUID(),
      values: { reopenWithinDays: days },
    });
  expect((await save(0, 120)).body.error.reason).toBe('CONFIGURATION_INVALID');
  const saved = await save(0, 30);
  expect(saved.body.data).toMatchObject({
    revision: 1,
    values: { reopenWithinDays: 30 },
  });
  const conflict = await save(0, 14);
  expect(conflict.status).toBe(409);
  expect(conflict.body.error.metadata.current.revision).toBe(1);
  expect((await fire(agent, id, 'reopen')).body.data.state).toBe('open');

  const executions = await send(
    lead,
    'GET',
    `/workflows/tickets/executions?q=NS-${created.number}`,
  );
  expect(executions.body.data).toMatchObject([
    {
      recordId: id,
      state: 'open',
      ownerId: agent.user.id,
      owner: { id: agent.user.id, name: agent.user.name },
    },
  ]);
  // Executions are ordered by their latest transition, not by creation.
  const byActivity = async (order: string) =>
    (
      await send(
        lead,
        'GET',
        `/workflows/tickets/executions?q=${encodeURIComponent('需要回电')}&order=${order}`,
      )
    ).body.data.map((row: Body) => row.recordId);
  expect(await byActivity('desc')).toEqual([id, second]);
  expect(await byActivity('asc')).toEqual([second, id]);
  const execution = await send(
    lead,
    'GET',
    `/workflows/tickets/executions/${id}`,
  );
  expect(
    execution.body.data.history.transitions.map((t: Body) => t.transition),
  ).toEqual(['$create', 'pause', 'wake', 'complete', 'reopen']);
  // Each step names who took it; the sweep's wake is the system's.
  expect(
    execution.body.data.history.transitions.map((t: Body) => [
      t.actorType,
      t.actor,
    ]),
  ).toEqual([
    ['person', { id: agent.user.id, name: agent.user.name }],
    ['person', { id: agent.user.id, name: agent.user.name }],
    ['system', null],
    ['person', { id: agent.user.id, name: agent.user.name }],
    ['person', { id: agent.user.id, name: agent.user.name }],
  ]);
});

test('the timeline records replies and notes with their SLA effects, and no customer message from staff', async ({
  testApp,
}) => {
  const { agent, company, contact } = await world(testApp);
  const id = (
    await send(agent, 'POST', '/tickets', {
      title: '数据导出失败',
      companyId: company.id,
      contactId: contact.id,
      ownerId: agent.user.id,
    })
  ).body.data.id as string;

  // A refused pause writes nothing.
  const refused = await send(agent, 'POST', `/tickets/${id}/entries`, {
    type: 'reply',
    content: '我们先排查一下。',
    then: { transition: 'pause', substatusId: 'substatus-scheduled' },
  });
  expect(refused.status).toBe(400);
  expect(
    (await send(agent, 'GET', `/tickets/${id}/entries`)).body.data,
  ).toHaveLength(1);

  const replied = await send(agent, 'POST', `/tickets/${id}/entries`, {
    type: 'reply',
    content: '请提供导出时间。',
    then: { transition: 'pause' },
  });
  expect(replied.status).toBe(201);
  expect(replied.body.data.entries.map((e: Body) => e.type)).toEqual([
    'reply',
    'activity',
  ]);
  expect(replied.body.data.ticket).toMatchObject({
    status: 'paused',
    substatus: { key: 'waitingCustomer' },
    sla: { timers: { firstResponse: { state: 'met' } } },
  });

  // A customer writes their own messages, in the portal: nobody records one for them.
  expect(
    (
      await send(agent, 'POST', `/tickets/${id}/entries`, {
        type: 'customerMessage',
        content: 'Yesterday at three.',
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await send(agent, 'POST', `/tickets/${id}/entries`, {
        type: 'note',
        content: '',
      })
    ).status,
  ).toBe(400);

  // Paging backwards from the newest.
  const first = await send(agent, 'GET', `/tickets/${id}/entries?limit=2`);
  expect(first.body.meta.hasMore).toBe(true);
  expect(first.body.data.map((e: Body) => e.type)).toEqual([
    'reply',
    'activity',
  ]);
  const older = await send(
    agent,
    'GET',
    `/tickets/${id}/entries?limit=10&before=${first.body.meta.cursor}`,
  );
  expect(older.body.data.map((e: Body) => e.type)).toEqual(['activity']);
  expect(older.body.meta.hasMore).toBe(false);

  // A reply can complete the ticket too, in the same transaction.
  const completed = await send(agent, 'POST', `/tickets/${id}/entries`, {
    type: 'reply',
    content: '已修复。',
    then: { transition: 'complete' },
  });
  expect(completed.status).toBe(201);
  expect(completed.body.data.ticket).toMatchObject({ status: 'done' });
});

test('each next response that ends leaves its round, and the ticket says how they went', async ({
  testApp,
  connection,
}) => {
  const { agent, company, contact } = await world(testApp);
  const id = (
    await send(agent, 'POST', '/tickets', {
      title: '令牌有效期',
      companyId: company.id,
      contactId: contact.id,
      ownerId: agent.user.id,
    })
  ).body.data.id as string;
  await connection.query
    .updateTable('tickets')
    .set({
      slaPolicy: JSON.stringify({
        hoursMode: 'always',
        workDays: null,
        dayStart: null,
        dayEnd: null,
        timezone: null,
        warnPercent: 20,
        firstResponse: 60,
        nextResponse: 120,
        resolution: 6000,
      }),
    })
    .where('id', '=', id)
    .execute();
  const roundStarted = (minutesAgo: number) =>
    connection.query
      .updateTable('tickets')
      .set({
        nextResponseStartedAt: new Date(Date.now() - minutesAgo * 60_000),
      })
      .where('id', '=', id)
      .execute();
  const reply = () =>
    send(agent, 'POST', `/tickets/${id}/entries`, {
      type: 'reply',
      content: '收到。',
    });
  const nextResponse = async () =>
    (await send(agent, 'GET', `/tickets/${id}`)).body.data.sla.timers
      .nextResponse;

  // The first reply ends no round.
  expect((await reply()).status).toBe(201);
  expect((await nextResponse()).rounds).toBeUndefined();

  // A reply in time ends one.
  await roundStarted(60);
  expect((await nextResponse()).state).toBe('ok');
  expect((await reply()).status).toBe(201);
  expect(await nextResponse()).toMatchObject({
    state: 'met',
    rounds: { total: 1, late: 0 },
  });

  // Completion counts one still owed as given: late, here, and that is what the whole ticket is left with.
  await roundStarted(180);
  expect((await fire(agent, id, 'complete')).status).toBe(200);
  const done = (await send(agent, 'GET', `/tickets/${id}`)).body.data;
  expect(done.sla.status).toBe('breached');
  expect(done.sla.timers.nextResponse).toMatchObject({
    state: 'breached',
    rounds: { total: 2, late: 1 },
  });
  const rounds = await connection.query
    .selectFrom('ticketNextResponses')
    .select(['late'])
    .where('ticketId', '=', id)
    .execute();
  expect(rounds.map((round) => Boolean(round.late)).sort()).toEqual([
    false,
    true,
  ]);
});

test('a ticket takes the service the company holds, and someone may change it', async ({
  testApp,
}) => {
  const { agent, lead, company, contact } = await world(testApp);
  const create = () =>
    send(agent, 'POST', '/tickets', {
      title: '服务匹配',
      companyId: company.id,
      contactId: contact.id,
      priority: 'urgent',
    });
  const term = (serviceId: string) =>
    send(lead, 'POST', `/companies/${company.id}/services`, {
      serviceId,
      startDate: '2020-01-01',
      endDate: '2099-12-31',
    });

  expect((await create()).body.data.service).toMatchObject({
    id: 'service-standard',
    isDefault: true,
  });
  await term('service-premium');
  const one = (await create()).body.data;
  expect(one.service).toMatchObject({
    id: 'service-premium',
    isDefault: false,
    termStatus: 'active',
  });
  // The premium service's urgent first response is 30 minutes.
  expect(one.sla.timers.firstResponse.target).toBe(30);

  // A company holds one service at a time.
  expect((await term('service-standard')).body.error.reason).toBe(
    'SERVICE_TERM_OVERLAP',
  );
  // A renewal that overlaps the first premium term: still one option, with the term that runs longest.
  expect(
    (
      await send(lead, 'POST', `/companies/${company.id}/services`, {
        serviceId: 'service-premium',
        startDate: '2020-01-01',
        endDate: '2098-12-31',
      })
    ).status,
  ).toBe(201);
  const options = await send(agent, 'GET', `/tickets/${one.id}/serviceOptions`);
  // The service it holds, and the catalog default.
  expect(
    options.body.data
      .map((o: Body) => [o.id, o.isDefault, o.endDate])
      .sort((a: string[], b: string[]) => a[0].localeCompare(b[0])),
  ).toEqual([
    ['service-premium', false, '2099-12-31'],
    ['service-standard', true, null],
  ]);
  expect(
    (
      await send(lead, 'PATCH', `/tickets/${one.id}`, {
        version: one.version,
        serviceId: 'nope',
      })
    ).body.error.reason,
  ).toBe('SERVICE_INVALID');
  const changed = await send(lead, 'PATCH', `/tickets/${one.id}`, {
    version: one.version,
    serviceId: 'service-standard',
  });
  expect(changed.body.data).toMatchObject({
    service: { id: 'service-standard' },
  });

  // Lists filter and sort in the database.
  const list = await send(
    lead,
    'GET',
    `/tickets?view=unassigned&sort=priority&companyId=${company.id}`,
  );
  expect(list.body.meta.total).toBe(2);
  // By its number as it reads, and as it read before, which old notices still say.
  expect(
    (
      await send(
        lead,
        'GET',
        `/tickets?q=${encodeURIComponent(`#${one.number}`)}`,
      )
    ).body.data,
  ).toMatchObject([{ id: one.id }]);
  expect(
    (await send(lead, 'GET', `/tickets?q=NS-${one.number}`)).body.data,
  ).toMatchObject([{ id: one.id }]);
  // By part of it, wherever in the number that part stands.
  const number = String(one.number);
  for (const part of [number.slice(0, 1), number.slice(-1)])
    expect(
      (await send(lead, 'GET', `/tickets?q=${part}`)).body.data.map(
        (row: { id: string }) => row.id,
      ),
    ).toContain(one.id);
  expect((await send(lead, 'GET', '/tickets?q=987654321')).body.data).toEqual(
    [],
  );
  // The supervisor changed a ticket's service, which is work on it: they take part in that one.
  expect(
    (await send(lead, 'GET', '/tickets?view=mine&sort=attention')).body.meta
      .total,
  ).toBe(1);
  expect(
    (
      await send(
        lead,
        'GET',
        `/tickets?sort=attention&status=unfinished&companyId=${company.id}`,
      )
    ).body.meta.total,
  ).toBe(2);
});

test('lists sort by the ticket number and by status rank, and refuse other fields', async ({
  testApp,
}) => {
  const { agent, lead, company, contact } = await world(testApp);
  const make = async (title: string) =>
    (
      await send(agent, 'POST', '/tickets', {
        title,
        companyId: company.id,
        contactId: contact.id,
        ownerId: agent.user.id,
      })
    ).body.data as Body;
  const first = await make('第一');
  const second = await make('第二');
  const third = await make('第三');
  expect((await fire(agent, first.id, 'complete')).status).toBe(200);
  expect((await fire(agent, third.id, 'pause')).status).toBe(200);

  const listed = async (sort: string, order: string) => {
    const response = await send(
      lead,
      'GET',
      `/tickets?companyId=${company.id}&sort=${sort}&order=${order}`,
    );
    expect(response.status).toBe(200);
    return response.body.data.map((t: Body) => t.id);
  };
  expect(await listed('number', 'asc')).toEqual([
    first.id,
    second.id,
    third.id,
  ]);
  expect(await listed('number', 'desc')).toEqual([
    third.id,
    second.id,
    first.id,
  ]);
  // By rank, not by code: pending, paused, done (alphabetically done would come first).
  expect(await listed('status', 'asc')).toEqual([
    second.id,
    third.id,
    first.id,
  ]);
  expect(await listed('status', 'desc')).toEqual([
    first.id,
    third.id,
    second.id,
  ]);

  // Chinese text does not order by pinyin in the database: the title is not a sort.
  const title = await send(lead, 'GET', '/tickets?sort=title');
  expect(title.status).toBe(400);
});

test('a search by number puts that ticket first, ahead of those whose numbers only hold its digits', async ({
  connection,
  testApp,
}) => {
  const { agent, lead, company, contact } = await world(testApp);
  const make = async () =>
    (
      await send(agent, 'POST', '/tickets', {
        title: 'Ticket',
        companyId: company.id,
        contactId: contact.id,
        ownerId: agent.user.id,
      })
    ).body.data as Body;
  const first = await make();
  // Give the second real ticket a larger number containing the first.
  // Creating every intervening number made setup depend on the suite order.
  const later = await make();
  const setNumber = (number: number) =>
    connection.query
      .updateTable('tickets')
      .set({ number })
      .where('id', '=', later.id)
      .execute();
  await setNumber(Number(`1${first.number}`));
  try {
    // Newest number first would put it last: the number typed still leads.
    const found = await send(
      lead,
      'GET',
      `/tickets?q=${encodeURIComponent(`#${first.number}`)}&sort=number&order=desc`,
    );
    expect(found.body.data[0].id).toBe(first.id);
    expect(found.body.data.map((t: Body) => t.id)).toContain(later.id);
    expect(found.body.meta.total).toBe(found.body.data.length);
  } finally {
    await setNumber(later.number);
  }
});

test('renaming the open state keeps the history it rewrites as it was stored', async ({
  connection,
  testApp,
}) => {
  const { agent, company, contact } = await world(testApp);
  const id = (
    await send(agent, 'POST', '/tickets', {
      title: '历史记录',
      companyId: company.id,
      contactId: contact.id,
      ownerId: agent.user.id,
    })
  ).body.data.id as string;
  const history = async () => {
    const rows = await connection.query
      .selectFrom('ticketEntries')
      .select('changes')
      .where('ticketId', '=', id)
      .where('changes', 'is not', null)
      .execute();
    // The query decodes a JSON column once: text here would mean it was written encoded twice.
    return rows.map(({ changes }) => changes) as unknown as {
      field: string;
      to: unknown;
    }[][];
  };
  const status = async () =>
    (await history()).flat().filter((change) => change.field === 'status');
  const { query } = connection;
  const run = (step: 'up' | 'down') =>
    (
      renameMigration[step] as unknown as (context: {
        query: typeof query;
      }) => Promise<void>
    )({ query });

  await run('down');
  for (const changes of await history())
    expect(Array.isArray(changes)).toBe(true);
  expect(await status()).toEqual([expect.objectContaining({ to: 'pending' })]);
  await run('up');
  for (const changes of await history())
    expect(Array.isArray(changes)).toBe(true);
  expect(await status()).toEqual([expect.objectContaining({ to: 'open' })]);
  expect((await send(agent, 'GET', `/tickets/${id}`)).body.data).toMatchObject({
    status: 'open',
    substatus: { key: 'open' },
  });
});

test('only supervisors and administrators delete a ticket entered by hand', async ({
  connection,
  testApp,
}) => {
  const { agent, lead, nobody, company, contact } = await world(testApp);
  const create = async (title: string) =>
    (
      await send(lead, 'POST', '/tickets', {
        title,
        companyId: company.id,
        contactId: contact.id,
        ownerId: agent.user.id,
      })
    ).body.data.id as string;
  const id = await create('录错了');

  // The owner handles it but may not delete it, and is told nothing can be done.
  expect(
    (await send(agent, 'GET', `/tickets/${id}`)).body.data.can.delete,
  ).toBe(false);
  expect((await send(agent, 'DELETE', `/tickets/${id}`)).status).toBe(403);
  expect((await send(nobody, 'DELETE', `/tickets/${id}`)).status).toBe(403);
  expect(await bare(nobody, 'DELETE', `/tickets/${id}`)).toBe(403);
  expect((await send(lead, 'GET', `/tickets/${id}`)).body.data.can.delete).toBe(
    true,
  );

  // A linked task stays, and says so; what belongs to the ticket goes with it.
  const task = (
    await send(lead, 'POST', '/tasks', {
      title: '联系客户',
      ownerId: lead.user.id,
      ticketIds: [id],
    })
  ).body.data;
  await send(lead, 'POST', `/tickets/${id}/entries`, {
    type: 'note',
    content: '记一笔',
  });
  expect((await send(lead, 'DELETE', `/tickets/${id}`)).status).toBe(204);
  expect((await send(lead, 'GET', `/tickets/${id}`)).status).toBe(404);
  expect((await send(lead, 'DELETE', `/tickets/${id}`)).status).toBe(404);
  for (const table of [
    'ticketEntries',
    'ticketTaskLinks',
    'ticketParticipants',
  ] as const)
    expect(
      await connection.query
        .selectFrom(table)
        .select('ticketId')
        .where('ticketId', '=', id)
        .execute(),
    ).toEqual([]);
  expect(
    await connection.query
      .selectFrom('lifecycleTransitions')
      .select('id')
      .where('lifecycle', '=', 'tickets')
      .where('recordId', '=', id)
      .execute(),
  ).toEqual([]);
  expect((await send(lead, 'GET', `/tasks/${task.id}`)).status).toBe(200);
  const taskEntries = (await send(lead, 'GET', `/tasks/${task.id}/entries`))
    .body.data as Body[];
  expect(taskEntries.map((entry) => entry.action)).toContain('ticketUnlinked');

  // A customer's ticket cannot be deleted, not even by the one who may delete.
  const fromPortal = await create('客户提交的');
  await connection.query
    .updateTable('tickets')
    .set({ source: 'portal' })
    .where('id', '=', fromPortal)
    .execute();
  expect(
    (await send(lead, 'GET', `/tickets/${fromPortal}`)).body.data.can.delete,
  ).toBe(false);
  const refused = await send(lead, 'DELETE', `/tickets/${fromPortal}`);
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('TICKET_NOT_MANUAL');

  // Nor one with an approval, which is the record of a decision: a document of the approvals plugin on the ticket.
  const withApproval = await create('有审批的');
  const now = new Date();
  await connection.query
    .insertInto('approvalFlowDocuments')
    .values({
      approvalKey: 'support-request',
      refKey: `ticket:${String(
        (
          await connection.query
            .selectFrom('tickets')
            .select('number')
            .where('id', '=', withApproval)
            .executeTakeFirstOrThrow()
        ).number,
      )}`,
      applicantId: lead.user.id,
      status: 'draft',
      lifecycle: 'approvalFlows:document:v1',
      title: 'draft',
      data: '{}',
      createdAt: now,
      updatedAt: now,
    })
    .execute();
  const kept = await send(lead, 'DELETE', `/tickets/${withApproval}`);
  expect(kept.status).toBe(400);
  expect(kept.body.error.reason).toBe('TICKET_HAS_APPROVALS');
  expect((await send(lead, 'GET', `/tickets/${withApproval}`)).status).toBe(
    200,
  );
});

test('deleting a ticket releases only its references and announces the change only on commit', async ({
  connection,
  testApp,
}) => {
  const { lead, company, contact } = await world(testApp);
  const create = async (title: string) =>
    (
      await send(lead, 'POST', '/tickets', {
        title,
        companyId: company.id,
        contactId: contact.id,
        ownerId: lead.user.id,
      })
    ).body.data.id as string;
  const id = await create('Entered twice');
  const other = await create('Keep this ticket');
  const { query } = connection;
  const createdAt = new Date();
  const chatId = randomUUID();
  const bindings = [
    { subjectType: 'ticket', subjectId: id },
    { subjectType: 'ticket', subjectId: other },
    { subjectType: 'company', subjectId: id },
  ];
  for (const binding of bindings) {
    const messageId = randomUUID();
    const common = {
      ...binding,
      id: randomUUID(),
      platform: 'slack',
      connectionId: 'test',
      chatId,
      createdAt,
    };
    await query
      .insertInto('messagingThreads')
      .values({
        ...common,
        rootMessageId: messageId,
      })
      .execute();
    await query
      .insertInto('messagingInbound')
      .values({
        ...common,
        messageId,
        rootMessageId: messageId,
        messageType: 'text',
        content: 'Question',
        state: 'handled',
      })
      .execute();
    await query
      .insertInto('messagingOutbound')
      .values({
        ...common,
        key: messageId,
        targetMessageId: messageId,
        kind: 'reply',
        content: 'Answer',
        state: 'sent',
      })
      .execute();
  }
  const forms = [id, other].map((ticketId) => ({
    id: randomUUID(),
    ticketId,
    createdAt,
    state: 'converted',
    name: 'Customer',
    email: 'customer@example.test',
    title: 'Help',
    description: 'Question',
  }));
  await query.insertInto('supportFormRequests').values(forms).execute();
  const suggestions = [
    { ticketId: other, action: 'maybeSame', value: id },
    { ticketId: id, action: 'maybeSame', value: other },
    { ticketId: other, action: 'addTag', value: id },
    { ticketId: other, action: 'maybeSame', value: randomUUID() },
  ].map((suggestion) => ({
    ...suggestion,
    id: randomUUID(),
    runId: randomUUID(),
    createdAt,
    reason: 'Suggested',
    status: 'pending',
  }));
  await query
    .insertInto('supportAgentSuggestions')
    .values(suggestions)
    .execute();

  async function checkReferences(deleted: boolean) {
    for (const table of [
      'messagingThreads',
      'messagingInbound',
      'messagingOutbound',
    ] as const) {
      const rows = await query
        .selectFrom(table)
        .select(['subjectType', 'subjectId'])
        .where('chatId', '=', chatId)
        .execute();
      const expected = deleted ? bindings.slice(1) : bindings;
      expect(rows).toHaveLength(expected.length);
      expect(rows).toEqual(expect.arrayContaining(expected));
    }
    for (const form of forms)
      expect(
        await query
          .selectFrom('supportFormRequests')
          .select(['state', 'ticketId'])
          .where('id', '=', form.id)
          .executeTakeFirstOrThrow(),
      ).toEqual({
        state: form.state,
        ticketId: deleted && form.ticketId === id ? null : form.ticketId,
      });
    const kept = await query
      .selectFrom('supportAgentSuggestions')
      .select('id')
      .where('ticketId', 'in', [id, other])
      .execute();
    expect(kept.map((row) => row.id).sort()).toEqual(
      suggestions
        .slice(deleted ? 2 : 0)
        .map((row) => row.id)
        .sort(),
    );
  }

  const commits: ReturnType<typeof changes>[] = [];
  let fail = true;
  const off = connection.onRepositoryMutation(
    { collections: ['tickets', 'supportFormRequests'], keys: false },
    {
      inTransaction(event) {
        if (fail && event.operation === 'deleteOne')
          throw new Error('Abort ticket deletion');
      },
      afterCommit(events) {
        commits.push(changes(events));
      },
    },
  );
  try {
    expect((await send(lead, 'DELETE', `/tickets/${id}`)).status).toBe(500);
    expect(commits).toEqual([]);
    expect((await send(lead, 'GET', `/tickets/${id}`)).status).toBe(200);
    await checkReferences(false);

    fail = false;
    expect((await send(lead, 'DELETE', `/tickets/${id}`)).status).toBe(204);
    expect(commits).toMatchObject([
      { tickets: new Set([id]), intake: new Set(['forms']) },
    ]);
    await checkReferences(true);
    expect((await send(lead, 'GET', `/tickets/${other}`)).status).toBe(200);
  } finally {
    off();
  }
});

test('an unrestricted administrator deletes a ticket entered by hand', async ({
  testApp,
}) => {
  const { lead, agent, company, contact } = await world(testApp);
  const id = (
    await send(lead, 'POST', '/tickets', {
      title: '管理员来删',
      companyId: company.id,
      contactId: contact.id,
      ownerId: agent.user.id,
    })
  ).body.data.id as string;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  expect((await send(admin, 'DELETE', `/tickets/${id}`)).status).toBe(204);
});

test('a ticket the customer opened keeps their description; its title may still change', async ({
  connection,
  testApp,
}) => {
  const { agent, company, contact } = await world(testApp);
  const create = async (title: string) =>
    (
      await send(agent, 'POST', '/tickets', {
        title,
        description: '客户写的',
        companyId: company.id,
        contactId: contact.id,
        ownerId: agent.user.id,
      })
    ).body.data.id as string;
  const versionOf = async (id: string) =>
    (await send(agent, 'GET', `/tickets/${id}`)).body.data.version as number;

  // Entered by hand: the description is the team's own.
  const manual = await create('手工录入');
  const changed = await send(agent, 'PATCH', `/tickets/${manual}`, {
    version: await versionOf(manual),
    description: '补充过的',
  });
  expect(changed.status).toBe(200);
  expect(changed.body.data.description).toBe('补充过的');

  // Opened by the customer: their words stay, while the title is the team's to rename.
  const fromMail = await create('来自邮件');
  await connection.query
    .updateTable('tickets')
    .set({ source: 'email' })
    .where('id', '=', fromMail)
    .execute();
  const refused = await send(agent, 'PATCH', `/tickets/${fromMail}`, {
    version: await versionOf(fromMail),
    description: '改掉客户的话',
  });
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('DESCRIPTION_FROM_CUSTOMER');
  // The customer's title was translated; a colleague's new one is the team's own words, so its translation goes.
  await connection.query
    .insertInto('supportTranslations')
    .values({
      id: randomUUID(),
      ticketId: fromMail,
      sourceKey: 'ticket',
      targetLanguage: 'zh-CN',
      language: 'en-US',
      requested: null,
      title: '邮件标题的译文',
      text: '客户来信的译文',
      runId: null,
      createdAt: new Date(),
    })
    .execute();
  const renamed = await send(agent, 'PATCH', `/tickets/${fromMail}`, {
    version: await versionOf(fromMail),
    title: '导出失败',
    description: '客户写的',
  });
  expect(renamed.status).toBe(200);
  expect(renamed.body.data.title).toBe('导出失败');
  expect(renamed.body.data.description).toBe('客户写的');
  expect(
    await connection.query
      .selectFrom('supportTranslations')
      .select(['title', 'text'])
      .where('ticketId', '=', fromMail)
      .execute(),
  ).toEqual([{ title: null, text: '客户来信的译文' }]);
});

test('tags are a settings dictionary', async ({ testApp }) => {
  const { agent, lead, company, contact } = await world(testApp);
  expect((await send(agent, 'GET', '/tags')).status).toBe(403);
  expect((await send(agent, 'GET', '/ticketOptions')).status).toBe(200);

  const vip = await send(lead, 'POST', '/tags', { name: 'VIP', color: 'red' });
  expect(vip.status).toBe(201);
  expect(
    (await send(lead, 'POST', '/tags', { name: 'vip' })).body.error.reason,
  ).toBe('TAG_NAME_TAKEN');
  const ticket = (
    await send(agent, 'POST', '/tickets', {
      title: '带标签',
      companyId: company.id,
      contactId: contact.id,
      tagIds: [vip.body.data.id],
    })
  ).body.data;
  expect(ticket.tags).toEqual([
    { id: vip.body.data.id, name: 'VIP', color: 'red' },
  ]);
  expect(
    (await send(lead, 'GET', `/tickets?tagId=${vip.body.data.id}`)).body.meta
      .total,
  ).toBe(1);
  expect(
    (await send(lead, 'DELETE', `/tags/${vip.body.data.id}`)).body.error.reason,
  ).toBe('TAG_IN_USE');
  expect((await send(lead, 'GET', '/tags')).body.data[0].ticketCount).toBe(1);
});

test('tags take a colour of their own and are reordered all at once', async ({
  testApp,
}) => {
  const { agent, lead } = await world(testApp);

  // A colour of one's own is #rrggbb, kept lower-case; anything else that is not a preset is refused.
  const own = await send(lead, 'POST', '/tags', {
    name: '自定义色',
    color: '#3B82F6',
  });
  expect(own.status).toBe(201);
  expect(own.body.data.color).toBe('#3b82f6');
  expect(
    (await send(lead, 'POST', '/tags', { name: '坏颜色', color: 'navy' }))
      .status,
  ).toBe(400);
  // A name is at most twenty characters, a Chinese character and a letter each counting one.
  expect(
    (await send(lead, 'POST', '/tags', { name: 'abcdefghijklmnopqrstu' }))
      .status,
  ).toBe(400);
  expect(
    (await send(lead, 'POST', '/tags', { name: 'abcdefghijklmnopqrst' }))
      .status,
  ).toBe(201);
  expect(
    (await send(lead, 'POST', '/tags', { name: `${'一'.repeat(20)}a` })).status,
  ).toBe(400);
  expect(
    (await send(lead, 'POST', '/tags', { name: '一二三四五六七八九十一' }))
      .status,
  ).toBe(201);
  const other = await send(lead, 'POST', '/tags', {
    name: '第二个',
    color: 'green',
  });

  const list = (await send(lead, 'GET', '/tags')).body.data as Body[];
  const reversed = [...list].reverse();
  const order = reversed.map((tag) => ({ id: tag.id, version: tag.version }));
  expect((await send(agent, 'POST', '/tags/reorder', { order })).status).toBe(
    403,
  );
  const moved = await send(lead, 'POST', '/tags/reorder', { order });
  expect(moved.status).toBe(200);
  expect(moved.body.data.map((tag: Body) => tag.id)).toEqual(
    reversed.map((tag) => tag.id),
  );
  expect(moved.body.data.map((tag: Body) => tag.sort)).toEqual(
    reversed.map((_, index) => (index + 1) * 10),
  );

  // An order read before a change moves nothing and answers the latest list.
  const stale = await send(lead, 'POST', '/tags/reorder', { order });
  expect(stale.status).toBe(409);
  expect(stale.body.error.reason).toBe('RECORD_CHANGED');
  expect(
    (await send(lead, 'GET', '/tags')).body.data.map((tag: Body) => tag.id),
  ).toEqual(reversed.map((tag) => tag.id));
  expect(other.status).toBe(201);
});

test('the seed gives agents and supervisors their ticket grants', async ({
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
  expect(grants['support-agent']).toEqual(
    expect.arrayContaining([
      resourceGrant(ticketsResource, {
        view: { tickets: all },
        create: {},
        handle: { tickets: all },
      }),
    ]),
  );
  expect(grants['support-supervisor']).toEqual(
    expect.arrayContaining([
      resourceGrant(ticketsResource, {
        view: { tickets: all },
        create: {},
        handle: { tickets: all },
        assign: { tickets: all },
        delete: { tickets: all },
      }),
      {
        resource: { type: 'resource', id: 'support.workflows' },
        actions: [{ action: 'read' }, { action: 'update' }],
      },
    ]),
  );
});

test('an internal note can be corrected by its author, and nothing else in the timeline can', async ({
  testApp,
  request,
}) => {
  const { admin, agent, other, nobody, company, contact, lead } =
    await world(testApp);
  const id = (
    await send(agent, 'POST', '/tickets', {
      title: 'Export fails',
      companyId: company.id,
      contactId: contact.id,
      ownerId: agent.user.id,
    })
  ).body.data.id as string;
  const write = async (type: 'note' | 'reply', content: string) =>
    (
      await send(agent, 'POST', `/tickets/${id}/entries`, { type, content })
    ).body.data.entries.find((entry: Body) => entry.type === type) as Body;
  const note = await write('note', 'Looks like the certificate');
  const reply = await write('reply', 'We are looking at it');
  expect(note.editedAt).toBeNull();
  const before = (await send(agent, 'GET', `/tickets/${id}`)).body.data;
  const path = `/tickets/${id}/entries/${note.id as string}`;

  // Not signed in; no access to tickets; another agent's ticket; a colleague who may handle it but did not write it.
  expect(
    (
      await request(path, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost',
          'idempotency-key': operationKey(),
        },
        body: JSON.stringify({ content: 'x' }),
      })
    ).status,
  ).toBe(401);
  expect((await send(nobody, 'PATCH', path, { content: 'x' })).status).toBe(
    403,
  );
  expect((await send(other, 'PATCH', path, { content: 'x' })).status).toBe(403);
  const byLead = await send(lead, 'PATCH', path, { content: 'x' });
  expect(byLead.status).toBe(403);
  expect(byLead.body.error.reason).toBe('NOTE_EDIT_DENIED');
  expect(
    (await send(admin, 'PATCH', path, { content: 'x' })).body.error.reason,
  ).toBe('NOTE_EDIT_DENIED');

  // A reply was said to the customer, and a missing entry is missing.
  const onReply = await send(
    agent,
    'PATCH',
    `/tickets/${id}/entries/${reply.id as string}`,
    { content: 'x' },
  );
  expect(onReply.status).toBe(403);
  expect(onReply.body.error.reason).toBe('NOTE_EDIT_DENIED');
  const missing = await send(
    agent,
    'PATCH',
    `/tickets/${id}/entries/${randomUUID()}`,
    { content: 'x' },
  );
  expect(missing.status).toBe(404);
  expect(missing.body.error.reason).toBe('ENTRY_NOT_FOUND');
  // A note with no files cannot be emptied.
  const empty = await send(agent, 'PATCH', path, { content: '   ' });
  expect(empty.status).toBe(400);

  const edited = await send(agent, 'PATCH', path, {
    content: 'It was the certificate',
  });
  expect(edited.status).toBe(200);
  expect(edited.body.data.content).toBe('It was the certificate');
  expect(edited.body.data.editedAt).toEqual(expect.any(String));
  // It keeps its place, and moves neither the ticket nor its timers.
  expect(edited.body.data.at).toBe(note.at);
  const after = (await send(agent, 'GET', `/tickets/${id}`)).body.data;
  expect(after.updatedAt).toBe(before.updatedAt);
  expect(after.version).toBe(before.version);
  expect(after.sla).toEqual(before.sla);
  const listed = (await send(agent, 'GET', `/tickets/${id}/entries`)).body.data;
  expect(listed.find((entry: Body) => entry.id === note.id).content).toBe(
    'It was the certificate',
  );
  expect(
    listed.find((entry: Body) => entry.id === reply.id).editedAt,
  ).toBeNull();
});

test('an internal note can be deleted by its author, and an agent’s by whoever handles the ticket, leaving its place on the timeline', async ({
  app,
  testApp,
}) => {
  const { agent, lead, company, contact } = await world(testApp);
  const id = (
    await send(agent, 'POST', '/tickets', {
      title: 'Export fails',
      companyId: company.id,
      contactId: contact.id,
      ownerId: agent.user.id,
    })
  ).body.data.id as string;
  const write = async (who: typeof agent, type: 'note' | 'reply') =>
    (
      await send(who, 'POST', `/tickets/${id}/entries`, {
        type,
        content: `${type} by ${who.user.id}`,
      })
    ).body.data.entries.find((entry: Body) => entry.type === type) as Body;
  const mine = await write(agent, 'note');
  const theirs = await write(lead, 'note');
  const reply = await write(agent, 'reply');
  const database = app.container.resolve(databaseManagerToken);
  const byAgent = await database.transaction((tx) =>
    appendEntry(tx, {
      ticketId: id,
      at: new Date(),
      type: 'note',
      actorType: 'agent',
      actorId: null,
      content: '### Findings\nThe certificate expired.',
    }),
  );
  const before = (await send(agent, 'GET', `/tickets/${id}`)).body.data;
  const remove = (who: typeof agent, entryId: string) =>
    send(who, 'DELETE', `/tickets/${id}/entries/${entryId}`);

  // Another person's note, a reply, and a missing entry cannot be deleted.
  const other = await remove(agent, String(theirs.id));
  expect(other.status).toBe(403);
  expect(other.body.error.reason).toBe('NOTE_DELETE_DENIED');
  expect((await remove(agent, String(reply.id))).body.error.reason).toBe(
    'NOTE_DELETE_DENIED',
  );
  expect((await remove(agent, randomUUID())).body.error.reason).toBe(
    'ENTRY_NOT_FOUND',
  );

  // Its author deletes it: its words are gone, and it says who deleted it and when.
  const deleted = await remove(agent, String(mine.id));
  expect(deleted.status).toBe(200);
  expect(deleted.body.data).toMatchObject({
    id: mine.id,
    content: null,
    deletedAt: expect.any(String),
    deletedBy: { id: agent.user.id },
  });
  // Once deleted it is not edited, and deleting it again changes nothing.
  expect(
    (
      await send(
        agent,
        'PATCH',
        `/tickets/${id}/entries/${mine.id as string}`,
        { content: 'back' },
      )
    ).body.error.reason,
  ).toBe('NOTE_EDIT_DENIED');
  expect((await remove(agent, String(mine.id))).status).toBe(200);

  // An agent's note, by a colleague who did not write anything of it.
  const agents = await remove(lead, byAgent.id);
  expect(agents.body.data).toMatchObject({
    content: null,
    deletedBy: { id: lead.user.id },
  });

  // Both keep their place on the timeline; the ticket and its timers do not move.
  const listed = (await send(agent, 'GET', `/tickets/${id}/entries`)).body.data;
  for (const gone of [mine.id, byAgent.id])
    expect(listed.find((entry: Body) => entry.id === gone).deletedAt).toEqual(
      expect.any(String),
    );
  expect(listed.find((entry: Body) => entry.id === theirs.id).content).toBe(
    theirs.content,
  );
  const after = (await send(agent, 'GET', `/tickets/${id}`)).body.data;
  expect(after.updatedAt).toBe(before.updatedAt);
  expect(after.sla).toEqual(before.sla);
});

test('on a ticket the customer cannot see, a note is the response', async ({
  testApp,
}) => {
  const { agent, company, contact } = await world(testApp);
  const id = (
    await send(agent, 'POST', '/tickets', {
      title: 'Printer offline',
      companyId: company.id,
      contactId: contact.id,
      ownerId: agent.user.id,
    })
  ).body.data.id as string;
  const before = (await send(agent, 'GET', `/tickets/${id}`)).body.data;
  expect(before.portalVisible).toBe(false);
  expect(before.sla.timers.firstResponse.state).not.toBe('met');

  await send(agent, 'POST', `/tickets/${id}/entries`, {
    type: 'note',
    content: 'Called them: on the way',
  });
  const after = (await send(agent, 'GET', `/tickets/${id}`)).body.data;
  expect(after.sla.timers.firstResponse.state).toBe('met');
});

test('company and contact pickers enforce access and filter the choices', async ({
  testApp,
  request,
}) => {
  const { admin, lead, nobody, company, contact } = await world(testApp);
  const name = `000 Picker ${randomUUID()}`;
  const other = (
    await send(lead, 'POST', '/companies', { name, ownerId: lead.user.id })
  ).body.data;
  const created = await send(lead, 'POST', '/contacts', {
    name: contact.name,
    companyId: other.id,
  });
  expect(created.status).toBe(201);
  const query = '?q=' + encodeURIComponent(name.toLowerCase());
  const companies = '/companyOptions' + query;
  const contacts = '/ticketOptions/contacts?companyId=' + company.id;
  async function checkAccess(path: string) {
    expect((await request(path)).status).toBe(401);
    expect((await send(nobody, 'GET', path)).status).toBe(403);
  }
  await checkAccess(companies);
  await checkAccess(contacts);
  expect((await send(lead, 'GET', '/companyOptions')).body.data).toContainEqual(
    expect.objectContaining({ id: other.id }),
  );
  expect(await send(admin, 'GET', companies)).toMatchObject({
    status: 200,
    body: { data: [{ id: other.id, name, owner: { id: lead.user.id } }] },
  });
  // Searching needs no more than the grant the picker is under, whoever holds it.
  expect((await send(lead, 'GET', companies)).body.data).toMatchObject([
    { id: other.id },
  ]);
  // Group bindings use the same two picker routes under each channel's own settings grant.
  const channels = [
    'supportFeishu',
    'supportDiscord',
    'supportSlack',
    'supportTeams',
    'supportWechat',
    'supportWhatsapp',
  ];
  for (const base of ['supportApiClients', ...channels]) {
    const path = `/${base}/companyOptions${query}`;
    await checkAccess(path);
    expect(await send(lead, 'GET', path)).toEqual({
      status: 200,
      body: { data: [{ id: other.id, name, logo: null }], meta: { total: 1 } },
    });
  }
  for (const base of channels) {
    const path = `/${base}/contactOptions?companyId=${company.id}`;
    await checkAccess(path);
    expect(await send(lead, 'GET', path)).toEqual({
      status: 200,
      body: {
        data: [{ id: contact.id, name: contact.name }],
        meta: { total: 1 },
      },
    });
  }
  expect(await send(lead, 'GET', contacts)).toMatchObject({
    status: 200,
    body: { data: [{ id: contact.id, name: contact.name }] },
  });
  expect(
    (await send(lead, 'GET', contacts + '&q=unmatched')).body.data,
  ).toEqual([]);
  expect((await send(lead, 'GET', '/ticketOptions/contacts')).status).toBe(400);
  // How to reach a contact is for whoever may view them; handling tickets alone gives the name to choose by.
  const reachable = await send(lead, 'POST', '/contacts', {
    name: 'Reachable',
    companyId: other.id,
    email: 'reachable@customer.test',
    jobTitle: 'Buyer',
  });
  expect(reachable.status).toBe(201);
  const role = `ticketsonly${randomUUID().slice(0, 8)}`;
  expect(
    (
      await send(admin, 'POST', '/authorization/permissionSets', {
        key: role,
        title: 'Tickets only',
        grants: [
          {
            resource: { type: 'resource', id: 'support.tickets' },
            actions: [
              {
                action: 'view',
                policy: {
                  type: 'composite',
                  scopes: { tickets: 'allRecords' },
                },
              },
            ],
          },
        ],
      })
    ).status,
  ).toBe(201);
  const reader = await person(testApp, admin, role, [role]);
  const choices = `/ticketOptions/contacts?companyId=${other.id}&q=reach`;
  expect((await send(lead, 'GET', choices)).body.data).toMatchObject([
    { email: 'reachable@customer.test', jobTitle: 'Buyer' },
  ]);
  expect((await send(reader, 'GET', choices)).body.data).toEqual([
    {
      id: reachable.body.data.id,
      name: 'Reachable',
      email: null,
      phone: null,
      jobTitle: null,
    },
  ]);
});
