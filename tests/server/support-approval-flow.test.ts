import { randomUUID } from 'node:crypto';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  approvalDefinitionsServiceToken,
  approvalManagementToken,
} from '@nocobase/app-plugin-approvals/server/tokens';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import type { Application } from '@nocobase/app-server/application';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import { expect } from 'vitest';

import dropApprovals from '../../database/main/migrations/202612220001_drop_support_approvals.js';
import dropApprovalData from '../../database/main/seeds/202612220002_support_drop_approval_data.js';
import { settledFor } from '../../server/providers/support-agents/draft-settled.js';
import {
  activateNewestSupportApprovalImport,
  openSupportApprovalOnce,
  SUPPORT_APPROVAL_KEY,
} from '../../server/support/approval-flow.js';
import { callApprovalFunction as call } from '../helpers/support-approvals.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

// Support's business approval is the approvals plugin's (`approvals/support-request/`): the application opens it once,
// the package's hooks read the ticket through `support.approvalTicket` and write its timeline through
// `support.recordApproval`, and a draft reads a decision back from that timeline. The application's own approvals are
// dropped by `202612220001_drop_support_approvals`, and what seeds wrote for them by
// `202612220002_support_drop_approval_data`.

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
  testApp: Parameters<typeof signIn>[0],
  admin: Session,
  username: string,
  sets: string[],
): Promise<Session> {
  const password = 'Support-test-123!';
  const created = await send(admin, 'POST', '/users', {
    name: username,
    username,
    email: `${username}@example.test`,
    password,
    roleScopes: { app: sets },
  });
  expect(created.status).toBe(201);
  return signIn(testApp, { username, password });
}

let worlds = 0;

async function world(testApp: Parameters<typeof signIn>[0]) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, `agent${n}`, ['support-agent']);
  const lead = await person(testApp, admin, `lead${n}`, ['support-supervisor']);
  const nobody = await person(testApp, admin, `nobody${n}`, []);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `Perchwood ${n}`,
      ownerId: lead.user.id,
    })
  ).body.data;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: 'Mira Holt',
      companyId: company.id,
    })
  ).body.data;
  const ticket = async (title = 'Invoice charged twice') =>
    (
      await send(agent, 'POST', '/tickets', {
        title,
        companyId: company.id,
        contactId: contact.id,
        ownerId: agent.user.id,
      })
    ).body.data as Body;
  return { admin, agent, lead, nobody, ticket };
}

const connectionOf = (app: Application): DatabaseConnection =>
  app.container.resolve(databaseManagerToken).connection();

const settings = (app: Application) =>
  connectionOf(app)
    .query.selectFrom('approvalFlowSettings')
    .select(['enabled', 'revision'])
    .where('key', '=', SUPPORT_APPROVAL_KEY)
    .executeTakeFirstOrThrow();

test('opens the business approval at startup once, and never reopens it once closed', async ({
  app,
}) => {
  // The startup opened it: submissions open, by nobody's hand.
  expect(await settings(app)).toMatchObject({ enabled: true });
  const definitions = app.container.resolve(approvalDefinitionsServiceToken);
  const connection = connectionOf(app);

  // Opened already, it is left as it is.
  expect(await openSupportApprovalOnce(connection, definitions)).toBe(false);

  // As a fresh import leaves it (closed, never opened or closed by anyone): opened.
  await connection.query
    .updateTable('approvalFlowSettings')
    .set({ enabled: false, revision: 0 })
    .where('key', '=', SUPPORT_APPROVAL_KEY)
    .execute();
  expect(await openSupportApprovalOnce(connection, definitions)).toBe(true);
  expect(await settings(app)).toMatchObject({ enabled: true, revision: 1 });

  // An administrator closes it: it stays closed, at startup too.
  const admin = await connection.query
    .selectFrom('user')
    .select('id')
    .where('username', '=', DEFAULT_ADMIN_CREDENTIALS.username)
    .executeTakeFirstOrThrow();
  await connection.transaction((tx) =>
    definitions.setEnabled(tx, SUPPORT_APPROVAL_KEY, String(admin.id), false),
  );
  expect(await openSupportApprovalOnce(connection, definitions)).toBe(false);
  expect(await settings(app)).toMatchObject({ enabled: false });

  // Opened again for the rest of the file.
  await connection.transaction((tx) =>
    definitions.setEnabled(tx, SUPPORT_APPROVAL_KEY, String(admin.id), true),
  );
});

test('uses a newer version imported from the repository at startup, and leaves submissions as they were', async ({
  app,
}) => {
  const definitions = app.container.resolve(approvalDefinitionsServiceToken);
  const management = app.container.resolve(approvalManagementToken);
  const connection = connectionOf(app);
  const inUse = async () =>
    (await management.versions(SUPPORT_APPROVAL_KEY, 1, 100)).data.find(
      (version) => version.current,
    )?.no;
  // Nothing newer than the version in use: nothing happens.
  const before = await inUse();
  expect(await activateNewestSupportApprovalImport(management)).toBeNull();

  // A deploy changed the package: the plugin imports it as a version waiting for an administrator.
  const root = await mkdtemp(join(tmpdir(), 'support-approval-'));
  try {
    const directory = join(root, SUPPORT_APPROVAL_KEY);
    await cp(join('approvals', SUPPORT_APPROVAL_KEY), directory, {
      recursive: true,
    });
    const file = join(directory, 'approval.json');
    const approval = JSON.parse(await readFile(file, 'utf8')) as Record<
      string,
      unknown
    >;
    await writeFile(
      file,
      JSON.stringify({ ...approval, description: 'Changed by a deploy.' }),
    );
    const imported = await definitions.importDirectory(directory, {
      startup: true,
    });
    expect(imported).toMatchObject({
      status: 'created',
      state: 'pendingActivation',
    });
    expect(await inUse()).toBe(before);

    // An administrator had closed submissions: the new version is used, and they stay closed.
    const admin = await connection.query
      .selectFrom('user')
      .select('id')
      .where('username', '=', DEFAULT_ADMIN_CREDENTIALS.username)
      .executeTakeFirstOrThrow();
    await connection.transaction((tx) =>
      definitions.setEnabled(tx, SUPPORT_APPROVAL_KEY, String(admin.id), false),
    );
    expect(await activateNewestSupportApprovalImport(management)).toBe(
      imported.versionNo,
    );
    expect(await inUse()).toBe(imported.versionNo);
    expect(await settings(app)).toMatchObject({ enabled: false });
    expect(await activateNewestSupportApprovalImport(management)).toBeNull();

    await connection.transaction((tx) =>
      definitions.setEnabled(tx, SUPPORT_APPROVAL_KEY, String(admin.id), true),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('an approval starts from a ticket the applicant may handle, keeps its number and title, and is decided on its timeline', async ({
  app,
  testApp,
}) => {
  const { admin, agent, lead, ticket } = await world(testApp);
  const open = await ticket();
  const form = (
    await send(agent, 'GET', `/approvalFlows/${SUPPORT_APPROVAL_KEY}/startForm`)
  ).body.data as Body;
  const start = (refKey: string | undefined, submit = true, by = agent) =>
    send(by, 'POST', `/approvalFlows/${SUPPORT_APPROVAL_KEY}/documents`, {
      versionId: form.versionId,
      revision: form.revision,
      values: {
        item: 'refund',
        amount: 1200,
        description: 'Refund the second charge.',
      },
      ...(refKey === undefined ? {} : { refKey }),
      submit,
      requestId: randomUUID(),
    });

  // Checked before the plugin's transaction, by the ejected create route: a ticket that is not there, or not a ticket.
  for (const refKey of ['ticket:999999', `ticket:${randomUUID()}`]) {
    const refused = await start(refKey);
    expect(refused.status).toBe(404);
    expect(refused.body.error.reason).toBe('TICKET_NOT_FOUND');
  }
  // One they may only look at: submitting it would make them a participant.
  const viewerSet = `ticket-viewer-${worlds}`;
  const set = await send(admin, 'POST', '/authorization/permissionSets', {
    key: viewerSet,
    title: 'Ticket viewer',
    grants: [
      {
        resource: { type: 'resource', id: 'support.tickets' },
        actions: [
          {
            action: 'view',
            policy: { type: 'composite', scopes: { tickets: 'allRecords' } },
          },
        ],
      },
    ],
  });
  expect(set.status).toBe(201);
  const viewer = await person(testApp, admin, `looker${worlds}`, [viewerSet]);
  expect((await send(viewer, 'GET', `/tickets/${open.id}`)).status).toBe(200);
  const looked = await start(`ticket:${open.number}`, true, viewer);
  expect(looked.status).toBe(404);
  expect(looked.body.error.reason).toBe('TICKET_NOT_FOUND');
  // A merged ticket.
  const merged = await ticket('Second report of the double charge');
  await connectionOf(app)
    .query.updateTable('tickets')
    .set({ mergedIntoId: open.id })
    .where('id', '=', merged.id)
    .execute();
  const onMerged = await start(`ticket:${merged.number}`);
  expect(onMerged.status).toBe(400);
  expect(onMerged.body.error.reason).toBe('TICKET_MERGED');
  // Started from the approval center, with no ticket: the beforeStart hook refuses it.
  expect((await start(undefined)).status).toBeGreaterThanOrEqual(400);

  // From the ticket: submitted, with the ticket's number and title, and written on its timeline.
  const created = await start(`ticket:${open.number}`);
  expect(created.status).toBe(201);
  const document = created.body.data as Body;
  expect(JSON.stringify(document)).toContain(String(open.number));
  expect(JSON.stringify(document)).toContain('Invoice charged twice');
  const actions = async () =>
    (
      await connectionOf(app)
        .query.selectFrom('ticketEntries')
        .select(['action', 'actorId'])
        .where('ticketId', '=', open.id)
        .where('action', 'like', 'approval%')
        .orderBy('id')
        .execute()
    ).map((row) => row.action);
  expect(await actions()).toEqual(['approvalSubmitted']);

  // A supervisor approves it: the decision is on the timeline too.
  const tasks = (await send(lead, 'GET', '/approvalFlows/tasks?box=pending'))
    .body.data as Body[];
  const task = tasks.find(
    (row) => String(row.document.id) === String(document.id),
  )?.task as Body | undefined;
  expect(task).toBeDefined();
  const opened = (
    await send(lead, 'GET', `/approvalFlows/documents/${document.id}`)
  ).body.data as Body;
  const approved = await send(
    lead,
    'POST',
    `/approvalFlows/tasks/${task!.id}/approve`,
    {
      requestId: randomUUID(),
      revision: opened.run.revision,
      comment: 'Covered by the duplicate-charge policy.',
    },
  );
  expect(approved.status).toBeLessThan(300);
  expect(await actions()).toEqual(['approvalSubmitted', 'approvalApproved']);
});

test('support.recordApproval writes the ticket timeline and makes the approver a participant, and a draft reads the decision', async ({
  app,
  testApp,
}) => {
  const { agent, lead, ticket } = await world(testApp);
  const open = await ticket();
  // What the package's hooks call when the approval is submitted and when it is decided.
  const documentId = '41';
  const record = (actorId: string, event: string, comment: string | null) =>
    call(app, 'support.recordApproval', actorId, {
      refKey: `ticket:${open.number}`,
      event,
      documentId,
      item: 'refund',
      amount: 1200,
      comment,
      at: new Date().toISOString(),
    });
  expect(await record(agent.user.id, 'submitted', null)).toEqual({
    recorded: true,
  });
  expect(
    await record(
      lead.user.id,
      'approved',
      'Refunded to the original card; 3 to 5 working days.',
    ),
  ).toEqual({ recorded: true });
  const entries = (
    await connectionOf(app)
      .query.selectFrom('ticketEntries')
      .select(['action', 'actorId', 'changes'])
      .where('ticketId', '=', open.id)
      .where('action', 'in', ['approvalSubmitted', 'approvalApproved'])
      .orderBy('id')
      .execute()
  ).map((entry) => ({
    action: entry.action,
    actorId: entry.actorId,
    changes: Object.fromEntries(
      (
        (typeof entry.changes === 'string'
          ? JSON.parse(entry.changes)
          : entry.changes) as { field: string; to: unknown }[]
      ).map((change) => [change.field, change.to]),
    ),
  }));
  expect(entries).toEqual([
    {
      action: 'approvalSubmitted',
      actorId: agent.user.id,
      changes: {
        approvalId: documentId,
        approvalNumber: documentId,
        approvalItemKey: 'refund',
        amount: '1200.00',
      },
    },
    {
      action: 'approvalApproved',
      actorId: lead.user.id,
      changes: {
        approvalId: documentId,
        approvalNumber: documentId,
        approvalItemKey: 'refund',
        amount: '1200.00',
        comment: 'Refunded to the original card; 3 to 5 working days.',
      },
    },
  ]);
  const participants = await connectionOf(app)
    .query.selectFrom('ticketParticipants')
    .select('userId')
    .where('ticketId', '=', open.id)
    .execute();
  expect(participants.map((row) => String(row.userId))).toContain(lead.user.id);

  // What a follow-up draft is written on: the decision, from the timeline.
  const settled = await settledFor(connectionOf(app), open.id);
  expect(settled?.ref).toEqual({ approvalId: documentId });
  expect(JSON.parse(settled!.settled)).toEqual({
    kind: 'approval',
    item: 'refund',
    decision: 'approved',
    amount: 1200,
    comment: 'Refunded to the original card; 3 to 5 working days.',
  });

  // Nothing is written for a ticket that is not there.
  expect(
    await call(app, 'support.recordApproval', lead.user.id, {
      refKey: 'ticket:999999',
      event: 'approved',
      documentId,
      item: 'refund',
      amount: null,
      comment: null,
      at: new Date().toISOString(),
    }),
  ).toEqual({ recorded: false });
});

test('the migration drops the old approvals with what they held, and its down brings the tables back empty', async ({
  app,
  testApp,
}) => {
  const { agent, ticket } = await world(testApp);
  const open = await ticket();
  const connection = connectionOf(app);
  const context = {
    builder: connection.builder,
    query: connection.query,
  } as never;
  const query = connection.query as any;
  const has = (name: string) => connection.builder.hasCollection(name);

  // As the release before left it: an approval with its comment and its log.
  await dropApprovals.down(context);
  expect(await has('approvals')).toBe(true);
  const now = new Date();
  const item = 'approval-item-legacy';
  await query
    .insertInto('approvalItems')
    .values({
      id: item,
      key: 'legacy',
      builtIn: false,
      sort: 0,
      enabled: true,
      createdAt: now,
      updatedAt: now,
      version: 1,
    })
    .execute();
  await query
    .insertInto('approvals')
    .values({
      id: 'approval-1',
      number: 1,
      itemId: item,
      ticketId: open.id,
      applicantId: agent.user.id,
      status: 'pending',
      statusChangedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .execute();
  await query
    .insertInto('approvalComments')
    .values({
      id: 'comment-1',
      approvalId: 'approval-1',
      authorId: agent.user.id,
      content: 'Please hurry.',
      createdAt: now,
      updatedAt: now,
    })
    .execute();
  await query
    .insertInto('approvalActivities')
    .values({
      id: 'activity-1',
      approvalId: 'approval-1',
      actorId: agent.user.id,
      action: 'edited',
      createdAt: now,
    })
    .execute();
  await dropApprovals.up(context);
  for (const name of ['approvals', 'approvalComments', 'approvalActivities'])
    expect({ name, kept: await has(name) }).toEqual({ name, kept: false });
  // The items stay, for the seeds of a new installation.
  expect(await has('approvalItems')).toBe(true);
  // Taken back, the tables are there again, empty; run again, they go again.
  await dropApprovals.down(context);
  expect(await query.selectFrom('approvals').select('id').execute()).toEqual(
    [],
  );
  await dropApprovals.up(context);
  expect(await has('approvals')).toBe(false);

  // The seed after it empties what earlier seeds wrote for approvals.
  await query
    .insertInto('supportCounters')
    .values({ key: 'approvalNumber', value: 3 })
    .execute();
  const set = await query
    .selectFrom('authorizationPermissionSets')
    .select(['id', 'grants'])
    .where('key', '=', 'support-agent')
    .executeTakeFirstOrThrow();
  const grants =
    typeof set.grants === 'string' ? JSON.parse(set.grants) : set.grants;
  await query
    .updateTable('authorizationPermissionSets')
    .set({
      grants: JSON.stringify([
        ...grants,
        {
          resource: { type: 'resource', id: 'support.approvals' },
          actions: [{ action: 'view' }],
        },
        {
          resource: { type: 'page', id: 'support.approvals' },
          actions: [{ action: 'access' }],
        },
      ]),
    })
    .where('id', '=', set.id)
    .execute();
  await dropApprovalData.run({ query: connection.query } as never);
  expect(
    await query.selectFrom('approvalItems').select('id').execute(),
  ).toEqual([]);
  expect(
    await query
      .selectFrom('supportCounters')
      .select('key')
      .where('key', '=', 'approvalNumber')
      .execute(),
  ).toEqual([]);
  const after = await query
    .selectFrom('authorizationPermissionSets')
    .select('grants')
    .where('id', '=', set.id)
    .executeTakeFirstOrThrow();
  const kept = (
    typeof after.grants === 'string' ? JSON.parse(after.grants) : after.grants
  ) as Body[];
  expect(kept.some((grant) => grant.resource.id === 'support.approvals')).toBe(
    false,
  );
  expect(kept).toHaveLength(grants.length);
});
