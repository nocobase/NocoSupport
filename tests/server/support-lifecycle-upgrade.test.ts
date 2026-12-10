import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import type {
  LifecycleParameterStore,
  LifecycleRuntime,
  ParameterGroup,
} from '@nocobase/lifecycle';
import { expect } from 'vitest';

import migration from '../../database/main/migrations/202611230200_freeze_lifecycle_parameters.js';
import { approvalLifecycle } from '../../server/lifecycles/approvals.js';
import { ticketLifecycle } from '../../server/lifecycles/tickets.js';
import {
  lifecycleParametersToken,
  lifecycleRuntimeToken,
} from '../../server/providers/lifecycles.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

// The upgrade that froze parameters at creation (`202611230200_freeze_lifecycle_parameters`), on a database as the
// release before left it: settings saved per group, records without the parameters they run by. The old layout is
// written through the store itself, which still writes a group under the key it is given, and read back through the
// runtime, so the migration is checked against what the framework stores and accepts, not against its own reading.

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

type Session = Awaited<ReturnType<typeof signIn>>;
type TestApp = Parameters<typeof signIn>[0];
type Body = Record<string, any>;
type App = { container: { resolve<T>(token: unknown): T } };

const DAY = 86_400_000;

async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
) {
  const response = await session.fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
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

const parsed = (value: unknown): Body => {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current);
  return current as Body;
};

const groupOf = (
  groups: readonly ParameterGroup[] | undefined,
  key: string,
): ParameterGroup => groups!.find((group) => group.key === key)!;

test('carries saved groups into one revision per definition and gives existing records their parameters', async ({
  app,
  testApp,
}) => {
  const container = (app as unknown as App).container;
  const database = container.resolve<{
    connection(): any;
    transaction<T>(work: (connection: unknown) => Promise<T>): Promise<T>;
  }>(databaseManagerToken);
  const query = database.connection().query;
  const store = container.resolve<LifecycleParameterStore>(
    lifecycleParametersToken,
  );
  const runtime = container.resolve<LifecycleRuntime>(lifecycleRuntimeToken);

  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, 'upagent', ['support-agent']);
  const lead = await person(testApp, admin, 'uplead', ['support-supervisor']);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: '升级客户',
      ownerId: lead.user.id,
    })
  ).body.data;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: '李雷',
      email: 'upgrade-customer@example.test',
      companyId: company.id,
    })
  ).body.data;
  const ticket = async () =>
    (
      await send(lead, 'POST', '/tickets', {
        title: `电脑蓝屏 ${randomUUID().slice(0, 4)}`,
        companyId: company.id,
        contactId: contact.id,
        ownerId: agent.user.id,
      })
    ).body.data;
  const open = await ticket();
  const waiting = await ticket();
  expect(
    (
      await send(agent, 'POST', `/lifecycles/tickets/${waiting.id}/fire`, {
        transition: 'pause',
        input: {},
        requestId: randomUUID(),
      })
    ).status,
  ).toBe(200);
  const refund = await query
    .selectFrom('approvalItems')
    .select('id')
    .where('key', '=', 'refund')
    .executeTakeFirst();
  const draft = (
    await send(agent, 'POST', '/approvals', {
      ticketId: open.id,
      itemId: refund.id,
      description: '退款',
    })
  ).body.data;

  // As the release before left it: two groups saved under their own keys, no record with parameters of its own,
  // nothing due.
  const save = (group: ParameterGroup, values: Body) =>
    database.transaction((connection) =>
      store.save(
        {
          scope: 'default',
          group,
          values,
          expectedRevision: 0,
          requestId: randomUUID(),
          actorId: lead.user.id,
          at: '2026-11-20T08:00:00.000Z',
        },
        connection,
      ),
    );
  const everyone = [
    { group: 1, type: 'role', referenceId: 'support-supervisor' },
  ];
  await save(
    groupOf(ticketLifecycle.parameterConfiguration?.groups, 'waitingCustomer'),
    { waitingCustomerEnabled: true, remindAfterDays: 2, closeAfterDays: 5 },
  );
  await save(
    groupOf(approvalLifecycle.parameterConfiguration?.groups, 'approvers'),
    {
      refund: [{ group: 1, type: 'user', referenceId: lead.user.id }],
      discount: everyone,
      extendService: everyone,
      outOfScope: everyone,
      other: [],
    },
  );
  await query
    .deleteFrom('lifecycleParameterSnapshots')
    .allowAllRows()
    .execute();
  await query
    .updateTable('tickets')
    .set({ lifecycleDueAt: null })
    .allowAllRows()
    .execute();
  const row = async (id: string) =>
    (await query
      .selectFrom('tickets')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst()) as Body;
  // Without the migration such a record cannot be read at all.
  await expect(
    runtime.resolveParameters('tickets', {
      record: (await row(waiting.id)) as never,
      transactionHandle: undefined,
      purpose: 'preview',
    }),
  ).rejects.toMatchObject({ code: 'PARAMETER_SNAPSHOT_MISSING' });

  const up = migration.up as unknown as (context: {
    query: unknown;
  }) => Promise<void>;
  const down = migration.down as unknown as typeof up;
  await up({ query });

  // What was saved reads as it was saved, one revision per definition; a group never saved keeps its defaults.
  expect(await store.readConfiguration('default', 'tickets')).toMatchObject({
    revision: 1,
    actorId: lead.user.id,
    values: {
      reopenWithinDays: 7,
      waitingCustomerEnabled: true,
      remindAfterDays: 2,
      closeAfterDays: 5,
    },
  });
  expect(await store.readConfiguration('default', 'approvals')).toMatchObject({
    revision: 1,
    values: {
      refund: [{ group: 1, type: 'user', referenceId: lead.user.id }],
      discount: everyone,
      other: [],
    },
  });
  const groups = (await send(lead, 'GET', '/workflows/tickets')).body.data
    .parameterGroups as Body[];
  expect(groups.find((group) => group.key === 'waitingCustomer')).toMatchObject(
    { revision: 1, values: { remindAfterDays: 2, closeAfterDays: 5 } },
  );
  expect(groups.find((group) => group.key === 'reopening')).toMatchObject({
    revision: 1,
    values: { reopenWithinDays: 7 },
  });

  // Every record runs by the parameters in force at the upgrade, marked as supplemented by it.
  expect(
    await runtime.resolveParameters('tickets', {
      record: (await row(waiting.id)) as never,
      transactionHandle: undefined,
      purpose: 'preview',
    }),
  ).toMatchObject({
    closeAfterDays: 5,
    remindAfterDays: 2,
    reopenWithinDays: 7,
  });
  const snapshots = (
    (await query
      .selectFrom('lifecycleParameterSnapshots')
      .select('payload')
      .execute()) as Body[]
  ).map((item) => parsed(item.payload));
  expect(
    snapshots.map((snapshot) => [snapshot.lifecycle, snapshot.recordId]).sort(),
  ).toEqual(
    [
      ['approvals', draft.id],
      ['tickets', open.id],
      ['tickets', waiting.id],
    ].sort(),
  );
  for (const snapshot of snapshots)
    expect(
      Object.values(snapshot.sources as Body).map((source) => [
        source.origin,
        source.revision,
      ]),
    ).toEqual(Object.keys(snapshot.sources as Body).map(() => ['upgrade', 1]));
  // The ticket already waiting is due when its own days are up; the open one is due nothing.
  const paused = await row(waiting.id);
  expect(
    new Date(paused.lifecycleDueAt).getTime() -
      new Date(paused.statusChangedAt).getTime(),
  ).toBe(5 * DAY);
  expect((await row(open.id)).lifecycleDueAt).toBeNull();

  // The records open and move as before: the ticket through its page and a transition, the approval to the one
  // approver the carried setting names.
  expect((await send(lead, 'GET', `/tickets/${waiting.id}`)).status).toBe(200);
  expect(
    (
      await send(agent, 'POST', `/lifecycles/tickets/${waiting.id}/fire`, {
        transition: 'resume',
        input: {},
        requestId: randomUUID(),
      })
    ).status,
  ).toBe(200);
  const submitted = await send(agent, 'PATCH', `/approvals/${draft.id}`, {
    version: draft.version,
    submit: true,
  });
  expect(submitted.body.data).toMatchObject({
    status: 'pending',
    approver: { id: lead.user.id },
    approverSource: 'rule',
  });

  // Run again, it changes nothing.
  await up({ query });
  expect(await store.readConfiguration('default', 'tickets')).toMatchObject({
    revision: 1,
  });
  expect(
    await query
      .selectFrom('lifecycleParameterSnapshots')
      .select('id')
      .execute(),
  ).toHaveLength(3);

  // Taken back: the supplemented parameters and the carried revisions go, the groups as saved before stay.
  await down({ query });
  expect(
    await query
      .selectFrom('lifecycleParameterSnapshots')
      .select('id')
      .execute(),
  ).toEqual([]);
  expect(await store.readConfiguration('default', 'tickets')).toBeUndefined();
  expect(await store.readConfiguration('default', 'approvals')).toBeUndefined();
  expect(await store.read('default', 'waitingCustomer')).toMatchObject({
    revision: 1,
    values: { closeAfterDays: 5 },
  });
  expect(await store.read('default', 'approvers')).toMatchObject({
    revision: 1,
    values: { refund: [{ referenceId: lead.user.id }] },
  });
});
