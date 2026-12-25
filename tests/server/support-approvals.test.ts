import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

import { SUPPORT_APPROVAL_KEY } from '../../server/support/approval-flow.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

// What the approvals pages read (`server/routes/support/approvals.ts`): the approvals plugin's documents with their
// ticket's facts, under the plugin's own rules on who sees which. Every write here is the plugin's.

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    // The example service catalog: tickets need a default service.
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

type TestApp = Parameters<typeof signIn>[0];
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

const get = (session: Session, path: string) => send(session, 'GET', path);

async function person(
  testApp: TestApp,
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

async function world(testApp: TestApp) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, `applicant${n}`, [
    'support-agent',
  ]);
  const other = await person(testApp, admin, `other${n}`, ['support-agent']);
  const lead = await person(testApp, admin, `decider${n}`, [
    'support-supervisor',
  ]);
  const nobody = await person(testApp, admin, `outsider${n}`, []);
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
  const ticket = (
    await send(agent, 'POST', '/tickets', {
      title: `Invoice charged twice ${n}`,
      companyId: company.id,
      contactId: contact.id,
      ownerId: agent.user.id,
    })
  ).body.data as Body;
  const start = async (values: Body, submit: boolean): Promise<string> => {
    const form = (
      await get(agent, `/approvalFlows/${SUPPORT_APPROVAL_KEY}/startForm`)
    ).body.data as Body;
    const created = await send(
      agent,
      'POST',
      `/approvalFlows/${SUPPORT_APPROVAL_KEY}/documents`,
      {
        versionId: form.versionId,
        revision: form.revision,
        values,
        refKey: `ticket:${ticket.number}`,
        submit,
        requestId: randomUUID(),
      },
    );
    expect(created.status).toBe(201);
    return String(created.body.data.id);
  };
  const decide = async (id: string, action: string, comment: string) => {
    const { task } = (await get(lead, `/approvals/${id}`)).body.data as Body;
    const done = await send(
      lead,
      'POST',
      `/approvalFlows/tasks/${task.id}/${action}`,
      {
        requestId: randomUUID(),
        revision: task.revision,
        comment,
        ...(action === 'return' ? { target: 'applicant' } : {}),
      },
    );
    expect(done.status).toBeLessThan(300);
  };
  return { admin, agent, other, lead, nobody, company, ticket, start, decide };
}

const refund = {
  item: 'refund',
  amount: 1200,
  description: 'Refund the second charge.',
};
const ids = (body: Body): string[] =>
  (body.data as Body[]).map((row) => String(row.id));

test('every read asks for a signed-in reader', async ({ request }) => {
  for (const path of [
    '/approvals',
    '/approvals/1',
    '/tickets/any/approvals',
    '/approvalTicketOptions',
  ])
    expect((await request(path)).status).toBe(401);
});

test('lists what waits on the reader, what they applied for, and every one with the plugin’s view', async ({
  testApp,
}) => {
  const people = await world(testApp);
  const { admin, agent, other, lead, nobody } = people;
  const { company, ticket, start, decide } = people;
  const submitted = await start(refund, true);
  const draft = await start({ item: 'discount', description: 'Later.' }, false);

  // The applicant's own, drafts included; a draft just saved is the latest of them.
  const mine = await get(agent, '/approvals?view=mine');
  expect(mine.status).toBe(200);
  expect(ids(mine.body)).toEqual([draft, submitted]);
  expect(
    ids((await get(agent, '/approvals?view=mine&order=asc')).body),
  ).toEqual([submitted, draft]);
  expect(
    ids((await get(agent, '/approvals?view=mine&page=2&pageSize=1')).body),
  ).toEqual([submitted]);
  expect(mine.body.data[1]).toMatchObject({
    number: Number(submitted),
    status: 'running',
    item: 'refund',
    amount: '1200.00',
    applicant: { id: agent.user.id },
    ticket: {
      id: ticket.id,
      number: ticket.number,
      title: ticket.title,
      owner: { id: agent.user.id },
      company: { id: company.id },
    },
  });
  expect(
    (mine.body.data[1].approvers as Body[]).map((row) => row.id),
  ).toContain(lead.user.id);
  expect(
    ids((await get(agent, '/approvals?view=mine&status=draft')).body),
  ).toEqual([draft]);
  expect(
    ids((await get(agent, '/approvals?view=mine&item=refund')).body),
  ).toEqual([submitted]);
  expect(
    ids(
      (
        await get(
          agent,
          `/approvals?view=mine&sort=number&order=asc&q=${ticket.number}`,
        )
      ).body,
    ),
  ).toEqual([submitted, draft]);

  // It waits on the supervisor, before and after they act on it.
  const queue = '/approvals?view=approver&status=running';
  expect(ids((await get(lead, queue)).body)).toContain(submitted);
  expect(ids((await get(agent, queue)).body)).toEqual([]);
  const counted = await get(lead, `${queue}&countOnly=true`);
  expect(counted.body).toMatchObject({ data: [], meta: { total: 1 } });
  await decide(submitted, 'approve', 'Covered by the policy.');
  expect(ids((await get(lead, queue)).body)).not.toContain(submitted);
  expect(
    ids((await get(lead, '/approvals?view=approver&status=approved')).body),
  ).toContain(submitted);

  // Everyone's needs the plugin's own view, which supervisors hold and agents do not; never another person's draft.
  for (const session of [admin, lead]) {
    const everyone = ids((await get(session, '/approvals?view=all')).body);
    expect(everyone).toContain(submitted);
    expect(everyone).not.toContain(draft);
  }
  for (const session of [other, nobody]) {
    const refused = await get(session, '/approvals?view=all');
    expect(refused.status).toBe(403);
    expect(refused.body.error.reason).toBe('APPROVALS_VIEW_DENIED');
    expect(ids((await get(session, '/approvals?view=mine')).body)).toEqual([]);
  }
  expect((await get(agent, '/approvals?sort=title')).status).toBe(400);
});

test('an approval says what happened to it and what the reader may do, to those who take part in it', async ({
  testApp,
}) => {
  const people = await world(testApp);
  const { admin, agent, other, lead, nobody } = people;
  const { ticket, start, decide } = people;
  const id = await start(refund, true);

  const applicant = (await get(agent, `/approvals/${id}`)).body.data as Body;
  expect(applicant).toMatchObject({
    status: 'running',
    description: 'Refund the second charge.',
    isApplicant: true,
    task: null,
    can: { edit: false, withdraw: true, delete: false },
    ticket: { id: ticket.id, canOpen: true },
  });
  const approver = (await get(lead, `/approvals/${id}`)).body.data as Body;
  expect(approver).toMatchObject({
    isApplicant: false,
    task: { approve: true, reject: true, return: true },
  });

  await decide(id, 'return', 'Add the order number.');
  expect((await get(agent, `/approvals/${id}`)).body.data).toMatchObject({
    status: 'returned',
    decisionComment: 'Add the order number.',
    can: { edit: true, resubmit: true },
  });
  const resubmitted = await send(
    agent,
    'POST',
    `/approvalFlows/documents/${id}/resubmit`,
    {
      requestId: randomUUID(),
      values: { ...refund, amount: 980.5 },
    },
  );
  expect(resubmitted.status).toBeLessThan(300);
  await decide(id, 'reject', 'Outside the refund window.');
  const rejected = (await get(agent, `/approvals/${id}`)).body.data as Body;
  expect(rejected).toMatchObject({
    status: 'rejected',
    amount: '980.50',
    decisionComment: 'Outside the refund window.',
    approvers: [{ id: lead.user.id }],
  });
  const history = rejected.history as Body[];
  expect(history.map((entry) => entry.action)).toEqual([
    'create',
    'submit',
    'return',
    'resubmit',
    'reject',
  ]);
  expect(history[3]!.changes).toEqual([
    expect.objectContaining({ field: 'amount' }),
  ]);

  // Whoever takes no part in it, and an approval that is not there.
  for (const session of [other, nobody]) {
    const refused = await get(session, `/approvals/${id}`);
    expect([403, 404]).toContain(refused.status);
    expect(JSON.stringify(refused.body)).not.toContain('Refund the second');
  }
  expect((await get(admin, '/approvals/999999')).status).toBe(404);
  expect((await get(lead, '/approvals/new')).status).toBe(400);
});

test('a draft is read by its applicant alone, not by who may view every approval', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const form = new FormData();
  form.append('file', new File([new Uint8Array([65, 66])], 'notes.txt'));
  const uploaded = await w.agent.fetch(
    `/approvalFlows/attachments?approvalKey=${SUPPORT_APPROVAL_KEY}`,
    { method: 'POST', headers: { origin: 'http://localhost' }, body: form },
  );
  expect(uploaded.status).toBe(201);
  const file = ((await uploaded.json()) as Body).data;
  const draft = await w.start(
    { item: 'other', description: 'Not yet.', attachments: [file] },
    false,
  );
  const submitted = await w.start(refund, true);
  const document = `/approvalFlows/documents/${draft}`;
  const paths = [
    `/approvals/${draft}`,
    document,
    `${document}/files/${file.fileId ?? file.id}`,
  ];
  for (const path of paths) {
    expect((await w.agent.fetch(path)).status).toBe(200);
    // The administrator holds every permission; the supervisor the plugin's view.
    for (const reader of [w.lead, w.admin, w.other]) {
      const refused = await get(reader, path);
      expect(refused.status).toBe(403);
      expect(refused.body.error.reason).toBe('NOT_PARTICIPANT');
    }
  }
  const listed = (session: Session, more = '') =>
    get(
      session,
      `/approvalFlows/documents?refKey=ticket:${w.ticket.number}${more}`,
    );
  expect(ids((await listed(w.agent)).body).sort()).toEqual(
    [draft, submitted].sort(),
  );
  for (const reader of [w.lead, w.admin]) {
    const all = await listed(reader);
    expect(ids(all.body)).toEqual([submitted]);
    expect(all.body.meta.total).toBe(1);
    expect(ids((await listed(reader, '&status=draft')).body)).toEqual([]);
    expect(ids((await listed(reader, '&status=draft,running')).body)).toEqual([
      submitted,
    ]);
    expect((await get(reader, `/approvals/${submitted}`)).status).toBe(200);
  }
});

test('one returned again and again is submitted again each time, by the round that came back', async ({
  testApp,
}) => {
  const { agent, lead, start, decide } = await world(testApp);
  const id = await start(refund, true);
  let first: Body | undefined;
  for (const amount of [900, 800, 700]) {
    await decide(id, 'return', 'Not yet.');
    const { returnedRun } = (await get(agent, `/approvals/${id}`)).body
      .data as Body;
    expect(returnedRun).toEqual({
      runId: expect.any(String),
      revision: expect.any(Number),
    });
    // Only its applicant has something to submit again.
    expect(
      ((await get(lead, `/approvals/${id}`)).body.data as Body).returnedRun,
    ).toBeNull();
    const again = (round: Body) =>
      send(agent, 'POST', `/approvalFlows/documents/${id}/resubmit`, {
        ...round,
        requestId: randomUUID(),
        values: { ...refund, amount },
      });
    if (first) expect((await again(first)).status).toBe(409);
    expect((await again(returnedRun)).status).toBeLessThan(300);
    first ??= returnedRun;
    expect((await get(agent, `/approvals/${id}`)).body.data).toMatchObject({
      status: 'running',
      returnedRun: null,
    });
  }
});

test('one withdrawn is its applicant’s to change, submit again or cancel for good', async ({
  testApp,
}) => {
  const { agent, start } = await world(testApp);
  const id = await start(refund, true);
  const act = async (action: string) => {
    const answer = await send(
      agent,
      'POST',
      `/approvalFlows/documents/${id}/${action}`,
      { requestId: randomUUID() },
    );
    expect(answer.status).toBeLessThan(300);
    return (await get(agent, `/approvals/${id}`)).body.data as Body;
  };
  const withdrawn = {
    status: 'returned',
    withdrawnToRevise: true,
    decisionComment: null,
    can: { edit: true, resubmit: true, cancel: true, withdraw: false },
  };
  expect(await act('withdraw')).toMatchObject(withdrawn);
  expect(await act('resubmit')).toMatchObject({
    status: 'running',
    withdrawnToRevise: false,
  });
  expect(await act('withdraw')).toMatchObject(withdrawn);
  const canceled = await act('cancel');
  expect(canceled).toMatchObject({
    status: 'withdrawn',
    withdrawnToRevise: false,
    can: { edit: false, resubmit: false, cancel: false },
  });
  expect((canceled.history as Body[]).map((entry) => entry.action)).toEqual([
    'create',
    'submit',
    'withdraw',
    'resubmit',
    'withdraw',
    'cancel',
  ]);
});

test('a ticket lists its approvals to who may view it, and what only the approval tells to who may open it', async ({
  testApp,
}) => {
  const { agent, other, lead, nobody, ticket, start, decide } =
    await world(testApp);
  const submitted = await start(refund, true);
  const draft = await start({ item: 'other', description: 'Later.' }, false);
  await decide(submitted, 'approve', 'Covered by the policy.');
  const path = `/tickets/${ticket.id}/approvals`;

  const own = await get(agent, path);
  expect(own.status).toBe(200);
  expect(ids(own.body)).toEqual([draft, submitted]);
  expect(own.body.data[1]).toMatchObject({
    canOpen: true,
    description: 'Refund the second charge.',
    decisionComment: 'Covered by the policy.',
  });
  expect(ids((await get(lead, path)).body)).toEqual([submitted]);

  // Another agent sees the ticket: the approval's line, with nothing of what was written on it.
  const seen = await get(other, path);
  expect(seen.body.data).toHaveLength(1);
  expect(seen.body.data[0]).toMatchObject({
    id: submitted,
    item: 'refund',
    canOpen: false,
    description: null,
    decisionComment: null,
  });

  expect((await get(nobody, path)).status).toBe(404);
  expect((await get(agent, `/tickets/${randomUUID()}/approvals`)).status).toBe(
    404,
  );
});

test('offers the tickets the reader handles for a new approval', async ({
  testApp,
}) => {
  const { agent, nobody, ticket } = await world(testApp);
  const found = await get(agent, `/approvalTicketOptions?q=${ticket.number}`);
  expect(found.status).toBe(200);
  expect(ids(found.body)).toContain(ticket.id);
  expect(
    ids((await get(agent, '/approvalTicketOptions?q=charged%20twice')).body),
  ).toContain(ticket.id);
  expect((await get(nobody, '/approvalTicketOptions')).body.data).toEqual([]);
});

test('an approval attachment is held to what the support uploads refuse, in the reader’s language', async ({
  testApp,
  connection,
}) => {
  const w = await world(testApp);
  const attach = async (name: string, bytes: Uint8Array<ArrayBuffer>) => {
    const form = new FormData();
    form.append('file', new File([bytes], name));
    const response = await w.agent.fetch(
      `/approvalFlows/attachments?approvalKey=${SUPPORT_APPROVAL_KEY}`,
      {
        method: 'POST',
        headers: { origin: 'http://localhost', 'accept-language': 'zh-CN' },
        body: form,
      },
    );
    return { status: response.status, body: (await response.json()) as Body };
  };
  const stored = async () =>
    (
      await connection.query
        .selectFrom('approvalFlowAttachments')
        .select('id')
        .where('uploadedById', '=', w.agent.user.id)
        .execute()
    ).length;
  const program = new Uint8Array([0x4d, 0x5a, 0x90, 0]);
  for (const [name, bytes, status, reason] of [
    ['setup.exe', new Uint8Array([1]), 400, 'FILE_TYPE_BLOCKED'],
    ['invoice.txt', program, 400, 'FILE_TYPE_BLOCKED'],
    ['invoice.pdf', new Uint8Array([1, 2, 3, 4]), 400, 'FILE_TYPE_MISMATCH'],
    ['big.txt', new Uint8Array(20 * 1024 * 1024 + 1), 413, 'BODY_TOO_LARGE'],
  ] as const) {
    const refused = await attach(name, bytes);
    expect(refused.status).toBe(status);
    expect(refused.body.error.reason).toBe(reason);
    // The approval pages show the sentence as it is; the framework words its own limit's refusal itself.
    if (status === 400)
      expect(refused.body.error.localizedMessage.message).toMatch(
        /[\u4e00-\u9fff]/u,
      );
  }
  expect(await stored()).toBe(0);
  expect((await attach('notes.txt', new Uint8Array([65, 66]))).status).toBe(
    201,
  );
  expect(await stored()).toBe(1);
});

test('a comment is told to the applicant and the approvers once, never to its writer', async ({
  testApp,
  connection,
}) => {
  const { agent, other, lead, ticket, start } = await world(testApp);
  const id = await start(refund, true);
  const comment = (session: typeof agent, requestId: string, words: string) =>
    send(session, 'POST', `/approvalFlows/documents/${id}/comment`, {
      requestId,
      comment: words,
    });
  const told = async (userId: string) =>
    await connection.query
      .selectFrom('supportNotices')
      .select(['data', 'targetPath'])
      .where('type', '=', 'approvalCommented')
      .where('userId', '=', userId)
      .execute();

  const requestId = randomUUID();
  expect((await comment(agent, requestId, 'The order is A-77.')).status).toBe(
    200,
  );
  // Sent again after an unknown answer.
  await comment(agent, requestId, 'The order is A-77.');
  const waiting = await told(lead.user.id);
  expect(waiting).toHaveLength(1);
  expect(waiting[0]!.targetPath).toBe(`/approvals/${id}`);
  let data: unknown = waiting[0]!.data;
  while (typeof data === 'string') data = JSON.parse(data);
  expect(data).toMatchObject({
    actor: { id: agent.user.id },
    approval: { number: Number(id), title: ticket.title },
    excerpt: 'The order is A-77.',
  });
  expect(await told(agent.user.id)).toEqual([]);

  expect((await comment(lead, randomUUID(), 'Which invoice?')).status).toBe(
    200,
  );
  expect(await told(agent.user.id)).toHaveLength(1);
  expect(await told(lead.user.id)).toHaveLength(1);

  // Refused, so nobody hears of it.
  expect(
    (await comment(other, randomUUID(), 'Not mine.')).status,
  ).toBeGreaterThanOrEqual(400);
  expect(await told(lead.user.id)).toHaveLength(1);
});
