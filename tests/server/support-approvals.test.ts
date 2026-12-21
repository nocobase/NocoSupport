import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

import fixedApprovalItems from '../../database/main/seeds/202611070040_support_fixed_approval_items.js';
import { resourceGrant } from '../helpers/support-grants.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';
import { approvalsResource } from '../../server/support/resources.js';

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
type TestApp = Parameters<typeof signIn>[0];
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

const fire = (
  session: Session,
  approvalId: string,
  transition: string,
  input: Body = {},
  expectVersion?: number,
) =>
  send(session, 'POST', `/lifecycles/approvals/${approvalId}/fire`, {
    transition,
    input,
    requestId: randomUUID(),
    ...(expectVersion === undefined ? {} : { expectVersion }),
  });

const entries = async (session: Session, ticketId: string) =>
  (
    (await send(session, 'GET', `/tickets/${ticketId}/entries`)).body
      .data as Body[]
  ).filter((entry) => String(entry.action).startsWith('approval'));

const reasons = (body: Body) =>
  (body.error.fieldViolations as Body[]).map((v) => [v.field, v.reason]);

const ITEM_KEYS = [
  'refund',
  'discount',
  'extendService',
  'outOfScope',
  'other',
];
const user = (id: string) => ({ type: 'user', referenceId: id });
const role = (key: string) => ({ type: 'role', referenceId: key });

/** Saves every item's approvers at once, as the workflow page does; an item left out has none. */
async function setApprovers(
  admin: Session,
  chosen: Partial<
    Record<string, readonly { type: string; referenceId: string }[]>
  >,
) {
  const group = (
    (await send(admin, 'GET', '/workflows/approvals')).body.data
      .parameterGroups as Body[]
  ).find((entry) => entry.key === 'approvers');
  const saved = await send(
    admin,
    'PUT',
    '/workflows/approvals/parameters/approvers',
    {
      revision: group.revision,
      requestId: randomUUID(),
      values: Object.fromEntries(
        ITEM_KEYS.map((key) => [
          key,
          (chosen[key] ?? []).map((choice, index) => ({
            group: index + 1,
            ...choice,
          })),
        ]),
      ),
    },
  );
  expect(saved.status).toBe(200);
  return saved.body.data.revision as number;
}

let worlds = 0;

/** People, a customer with a portal account, tickets and the built-in items: one application serves the file. */
async function world(testApp: TestApp) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, `agent${n}`, ['support-agent']);
  const other = await person(testApp, admin, `other${n}`, ['support-agent']);
  const lead = await person(testApp, admin, `lead${n}`, ['support-supervisor']);
  const boss = await person(testApp, admin, `boss${n}`, ['support-supervisor']);
  const nobody = await person(testApp, admin, `nobody${n}`, []);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `审批客户${n}`,
      ownerId: lead.user.id,
    })
  ).body.data;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: '韩梅梅',
      email: `customer${n}@example.test`,
      companyId: company.id,
    })
  ).body.data;
  const portal = await send(lead, 'PATCH', `/contacts/${contact.id}`, {
    version: contact.version,
    portalAccess: true,
  });
  expect(portal.status).toBe(200);
  const customerId = portal.body.data.portal.userId as string;
  const ticket = (
    await send(agent, 'POST', '/tickets', {
      title: `退款申请${n}`,
      companyId: company.id,
      contactId: contact.id,
      ownerId: agent.user.id,
    })
  ).body.data;
  const leadTicket = (
    await send(lead, 'POST', '/tickets', {
      title: `主管的工单${n}`,
      companyId: company.id,
      contactId: contact.id,
      ownerId: lead.user.id,
    })
  ).body.data;
  const items = (await send(lead, 'GET', '/approvalItems')).body.data as Body[];
  const item = (key: string) => items.find((entry) => entry.key === key)!;
  // Clear the approvers other worlds set, so each world matches its own.
  await setApprovers(admin, {});
  return {
    admin,
    agent,
    other,
    lead,
    boss,
    nobody,
    customerId,
    ticket,
    leadTicket,
    refund: item('refund'),
    discount: item('discount'),
  };
}

test('declares every route and asks for a session', async ({
  app,
  request,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  for (const path of [
    '/approvals',
    '/approvals/x',
    '/approvals/approverPreview',
    '/approvalApprovers',
    '/approvalTicketOptions',
    '/approvalItems',
    '/approvalApproverOptions',
    '/workflows/approvals/parameters/approvers/history',
    '/tickets/x/approvals',
    '/lifecycles/approvals/lifecycle',
    '/lifecycles/approvals/x',
  ])
    expect({ path, status: (await request(path)).status }).toEqual({
      path,
      status: 401,
    });
});

test("an agent starts an approval on a ticket they handle; the item's approvers setting names the approver, who decides", async ({
  testApp,
}) => {
  const { admin, agent, other, lead, nobody, customerId, ticket, refund } =
    await world(testApp);
  await setApprovers(admin, { refund: [user(lead.user.id)] });

  const input = {
    ticketId: ticket.id,
    itemId: refund.id,
    amount: '120.5',
    description: '客户要求退款',
  };
  // Permission comes before the body and the operation key.
  expect(await bare(nobody, 'POST', '/approvals')).toBe(403);
  expect((await send(nobody, 'GET', '/approvals?view=mine')).status).toBe(403);
  expect(
    (await send(agent, 'POST', '/approvals', { ...input, ticketId: 'missing' }))
      .body.error.reason,
  ).toBe('TICKET_INVALID');
  expect(
    (await send(agent, 'POST', '/approvals', { ...input, itemId: 'missing' }))
      .body.error.reason,
  ).toBe('ITEM_INVALID');
  // What it is for is held as a ticket's description is: 6000 characters.
  expect(
    (
      await send(agent, 'POST', '/approvals', {
        ...input,
        description: '长'.repeat(6001),
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await send(agent, 'POST', '/approvals', {
        ...input,
        approverId: agent.user.id,
      })
    ).body.error.reason,
  ).toBe('APPROVER_IS_APPLICANT');
  // A customer's portal account is never an approver.
  expect(
    (
      await send(agent, 'POST', '/approvals', {
        ...input,
        approverId: customerId,
      })
    ).body.error.reason,
  ).toBe('APPROVER_INVALID');
  // Nor a colleague who may not decide approvals.
  expect(
    (
      await send(agent, 'POST', '/approvals', {
        ...input,
        approverId: nobody.user.id,
      })
    ).body.error.reason,
  ).toBe('APPROVER_INVALID');

  // The setting's preview never names the caller.
  expect(
    (await send(agent, 'GET', `/approvals/approverPreview?itemId=${refund.id}`))
      .body.data,
  ).toEqual({ approvers: [{ id: lead.user.id, name: lead.user.name }] });
  expect(
    (await send(lead, 'GET', `/approvals/approverPreview?itemId=${refund.id}`))
      .body.data,
  ).toEqual({ approvers: [] });

  const key = operationKey();
  const created = await send(agent, 'POST', '/approvals', input, key);
  expect(created.status).toBe(201);
  const draft = created.body.data;
  expect(draft).toMatchObject({
    status: 'draft',
    amount: '120.50',
    item: { id: refund.id, key: 'refund', name: null },
    // Its owner is the ticket's.
    ticket: {
      id: ticket.id,
      number: ticket.number,
      canOpen: true,
      owner: { id: agent.user.id },
    },
    applicant: { id: agent.user.id },
    approver: { id: lead.user.id },
    approverSource: 'rule',
    approverChoices: { approvers: [{ id: lead.user.id }] },
    isApplicant: true,
    isApprover: false,
    version: 1,
    can: {
      edit: true,
      delete: true,
      submit: true,
      withdraw: false,
      decide: false,
    },
    history: [
      { transition: 'create', to: 'draft', actor: { id: agent.user.id } },
    ],
  });
  expect(draft.number).toBeGreaterThanOrEqual(1);
  const replay = await send(agent, 'POST', '/approvals', input, key);
  expect(replay.body.data.id).toBe(draft.id);
  const next = (await send(agent, 'POST', '/approvals', input)).body.data;
  expect(next.number).toBe(draft.number + 1);
  // A draft says nothing on the ticket.
  expect(await entries(agent, ticket.id)).toEqual([]);

  // Only the applicant submits; only the approver decides, and a rejection needs a reason.
  const foreign = await fire(other, draft.id, 'submit');
  expect(foreign.status).toBe(403);
  expect(foreign.body.error.metadata.blockers[0].code).toBe('APPLICANT_ONLY');
  const submitted = await fire(agent, draft.id, 'submit', {}, draft.version);
  expect(submitted.status).toBe(200);
  expect(submitted.body.data.state).toBe('pending');
  expect((await fire(other, draft.id, 'approve')).body.error.reason).toBe(
    'APPROVAL_ACTION_DENIED',
  );
  expect((await fire(agent, draft.id, 'withdraw', {}, 1)).status).toBe(409);
  const noReason = await fire(lead, draft.id, 'reject', { comment: ' ' });
  expect(noReason.status).toBe(400);
  expect(noReason.body.error.fieldViolations[0].field).toBe('input.comment');
  const rejected = await fire(lead, draft.id, 'reject', {
    comment: '超出授权',
  });
  expect(rejected.status).toBe(200);

  const seen = (await send(agent, 'GET', `/approvals/${draft.id}`)).body.data;
  expect(seen).toMatchObject({
    status: 'rejected',
    decisionComment: '超出授权',
    can: { edit: false, delete: false, decide: false },
  });
  expect(
    seen.history.map((entry: Body) => [
      entry.transition,
      entry.actor.name,
      entry.comment,
      entry.approver?.id ?? null,
    ]),
  ).toEqual([
    ['create', agent.user.name, null, null],
    ['submit', agent.user.name, null, lead.user.id],
    ['reject', lead.user.name, '超出授权', null],
  ]);
  const decider = (await send(lead, 'GET', `/approvals/${draft.id}`)).body.data;
  expect(decider).toMatchObject({ isApprover: true, isApplicant: false });

  // The ticket's timeline tells the submission and the decision, in text that outlives the records.
  const actions = (await entries(agent, ticket.id)).map(
    (entry) => entry.action,
  );
  expect(actions.sort()).toEqual(['approvalRejected', 'approvalSubmitted']);
  const submittedEntry = (await entries(agent, ticket.id)).find(
    (entry) => entry.action === 'approvalSubmitted',
  )!;
  expect(submittedEntry.customerVisible).toBe(false);
  expect(submittedEntry.changes).toEqual(
    expect.arrayContaining([
      { field: 'approvalNumber', from: null, to: draft.number },
      { field: 'approvalItemKey', from: null, to: 'refund' },
      { field: 'approvalItemName', from: null, to: null },
      { field: 'amount', from: null, to: '120.50' },
      { field: 'approverId', from: null, to: lead.user.id },
      { field: 'approverName', from: null, to: lead.user.name },
    ]),
  );

  // The ticket lists its approvals and counts them.
  const listed = await send(agent, 'GET', `/tickets/${ticket.id}/approvals`);
  expect(
    listed.body.data.map((row: Body) => [
      row.id,
      row.canOpen,
      row.description,
      row.decisionComment,
    ]),
  ).toEqual([
    // Its description and its approver's comment too, for the row's preview, to who may open it.
    [next.id, true, '客户要求退款', null],
    [draft.id, true, '客户要求退款', '超出授权'],
  ]);
  expect(
    (await send(agent, 'GET', `/tickets/${ticket.id}`)).body.data.approvalCount,
  ).toBe(2);
  expect(
    (await send(nobody, 'GET', `/tickets/${ticket.id}/approvals`)).status,
  ).toBe(403);
});

test('submitting and deciding approvals each count as work on the ticket once', async ({
  testApp,
}) => {
  const { agent, other, lead, leadTicket, refund } = await world(testApp);
  const participants = async () =>
    (
      await send(lead, 'GET', `/tickets/${leadTicket.id}`)
    ).body.data.participantIds.sort();
  const submit = async () => {
    const request = await send(agent, 'POST', '/approvals', {
      ticketId: leadTicket.id,
      itemId: refund.id,
      description: '退款',
      approverId: other.user.id,
      submit: true,
    });
    expect(request.status).toBe(201);
    return request.body.data.id as string;
  };
  const first = await submit();
  expect(await participants()).toEqual([agent.user.id]);
  expect(
    (await fire(other, first, 'reject', { comment: '缺少凭证' })).status,
  ).toBe(200);
  const both = [agent.user.id, other.user.id].sort();
  expect(await participants()).toEqual(both);

  const second = await submit();
  expect((await fire(other, second, 'approve')).status).toBe(200);
  expect(await participants()).toEqual(both);
});

test('draft and withdrawn approvals still offer their original approver after the setting changes', async ({
  testApp,
}) => {
  const { admin, agent, lead, boss, ticket, refund } = await world(testApp);
  const input = {
    ticketId: ticket.id,
    itemId: refund.id,
    description: 'Refund request',
  };
  await setApprovers(admin, { refund: [user(lead.user.id)] });
  const draft = (await send(agent, 'POST', '/approvals', input)).body.data;
  const pending = (
    await send(agent, 'POST', '/approvals', { ...input, submit: true })
  ).body.data;
  expect((await fire(agent, pending.id, 'withdraw')).body.data.state).toBe(
    'withdrawn',
  );

  await setApprovers(admin, { refund: [user(boss.user.id)] });
  for (const [id, status] of [
    [draft.id, 'draft'],
    [pending.id, 'withdrawn'],
  ]) {
    const path = `/approvals/${id}`;
    const detail = (await send(agent, 'GET', path)).body.data;
    expect(detail).toMatchObject({
      status,
      approverChoices: { approvers: [{ id: lead.user.id }] },
    });
    const submitted = await send(agent, 'PATCH', path, {
      version: detail.version,
      approverId: detail.approverChoices.approvers[0].id,
      submit: true,
    });
    expect(submitted.body.data).toMatchObject({
      status: 'pending',
      approver: { id: lead.user.id },
      approverSource: 'manual',
    });
  }

  const fresh = (await send(agent, 'POST', '/approvals', input)).body.data;
  expect(fresh.approverChoices).toMatchObject({
    approvers: [{ id: boss.user.id }],
  });
});

test('save and submit in one request; a refusal saves nothing, and a draft keeps the approvers it was created with', async ({
  testApp,
}) => {
  const { admin, agent, other, lead, boss, ticket, refund } =
    await world(testApp);
  const mine = async () =>
    (await send(agent, 'GET', '/approvals?view=mine')).body.meta
      .total as number;
  const before = await mine();
  const refused = await send(agent, 'POST', '/approvals', {
    ticketId: ticket.id,
    itemId: refund.id,
    submit: true,
  });
  expect(refused.status).toBe(400);
  // No approvers set and none chosen: the approver is missing too.
  expect(reasons(refused.body)).toEqual([
    ['description', 'DESCRIPTION_REQUIRED'],
    ['approverId', 'APPROVER_REQUIRED'],
  ]);
  expect(await mine()).toBe(before);

  // Created and submitted at once, to a person the applicant chose: anyone, while the item has no approvers set.
  const direct = await send(agent, 'POST', '/approvals', {
    ticketId: ticket.id,
    itemId: refund.id,
    description: '直接提交',
    approverId: other.user.id,
    submit: true,
  });
  expect(direct.status).toBe(201);
  expect(direct.body.data).toMatchObject({
    status: 'pending',
    approver: { id: other.user.id },
    approverSource: 'manual',
    can: { withdraw: true, edit: false },
  });
  expect(
    (await fire(agent, direct.body.data.id, 'withdraw')).body.data.state,
  ).toBe('withdrawn');

  // Withdrawn, it is the applicant's again, as in NocoCRM: changed, submitted once more, and deleted.
  const read = async () =>
    (await send(agent, 'GET', `/approvals/${direct.body.data.id}`)).body.data;
  const withdrawn = await read();
  expect(withdrawn).toMatchObject({
    status: 'withdrawn',
    can: { edit: true, submit: true },
  });
  const changed = await send(
    agent,
    'PATCH',
    `/approvals/${direct.body.data.id}`,
    {
      version: withdrawn.version,
      description: '改过再提交',
      approverId: lead.user.id,
      submit: true,
    },
  );
  expect(changed.status).toBe(200);
  expect(changed.body.data).toMatchObject({
    status: 'pending',
    description: '改过再提交',
    approver: { id: lead.user.id },
  });
  // Each submission is named with whom it went to then, not with today's approver.
  expect(
    changed.body.data.history
      .filter((entry: Body) => entry.transition === 'submit')
      .map((entry: Body) => entry.approver.id),
  ).toEqual([other.user.id, lead.user.id]);
  // The edits before it are in its history: the approver as they read then, and the description.
  expect(
    changed.body.data.activities.map((entry: Body) => [
      entry.action,
      entry.from?.id ?? null,
      entry.to?.id ?? null,
      entry.actor.id,
    ]),
  ).toEqual([
    ['approverChanged', other.user.id, lead.user.id, agent.user.id],
    ['descriptionChanged', null, null, agent.user.id],
  ]);
  expect(
    (await fire(agent, direct.body.data.id, 'withdraw')).body.data.state,
  ).toBe('withdrawn');
  expect(
    (await send(agent, 'DELETE', `/approvals/${direct.body.data.id}`)).status,
  ).toBe(204);

  // A draft follows the setting as it was when the draft was created: a change before submission reaches new
  // approvals only.
  await setApprovers(admin, { refund: [user(lead.user.id)] });
  const earlier = (
    await send(agent, 'POST', '/approvals', {
      ticketId: ticket.id,
      itemId: refund.id,
    })
  ).body.data;
  expect(earlier.approver.id).toBe(lead.user.id);
  await setApprovers(admin, { refund: [user(boss.user.id)] });
  const submitted = await send(agent, 'PATCH', `/approvals/${earlier.id}`, {
    version: earlier.version,
    description: '规则变之前建的',
    submit: true,
  });
  expect(submitted.body.data).toMatchObject({
    status: 'pending',
    approver: { id: lead.user.id },
    approverSource: 'rule',
  });
  expect((await fire(agent, earlier.id, 'withdraw')).body.data.state).toBe(
    'withdrawn',
  );
  expect((await send(agent, 'DELETE', `/approvals/${earlier.id}`)).status).toBe(
    204,
  );
  // One created now takes the setting as it is now.
  const draft = (
    await send(agent, 'POST', '/approvals', {
      ticketId: ticket.id,
      itemId: refund.id,
    })
  ).body.data;
  expect(draft.approver.id).toBe(boss.user.id);

  // Only the applicant changes it; a stale version is refused with the latest.
  expect(
    (
      await send(other, 'PATCH', `/approvals/${draft.id}`, {
        version: draft.version,
        description: 'x',
      })
    ).body.error.reason,
  ).toBe('APPROVAL_APPLICANT_ONLY');
  const empty = await send(agent, 'PATCH', `/approvals/${draft.id}`, {
    version: draft.version,
    description: '  ',
    submit: true,
  });
  expect(reasons(empty.body)).toEqual([
    ['description', 'DESCRIPTION_REQUIRED'],
  ]);
  const kept = (await send(agent, 'GET', `/approvals/${draft.id}`)).body.data;
  expect(kept).toMatchObject({
    status: 'draft',
    description: null,
    version: draft.version,
  });

  const saved = await send(agent, 'PATCH', `/approvals/${draft.id}`, {
    version: draft.version,
    description: '规则变了',
    submit: true,
  });
  expect(saved.status).toBe(200);
  expect(saved.body.data).toMatchObject({
    status: 'pending',
    approver: { id: boss.user.id },
    approverSource: 'rule',
  });
  const stale = await send(agent, 'PATCH', `/approvals/${draft.id}`, {
    version: draft.version,
    description: '再改',
  });
  expect(stale.status).toBe(409);
  expect(stale.body.error.reason).toBe('RECORD_CHANGED');
  expect(stale.body.error.metadata.record.status).toBe('pending');

  // Several approvers through a role: the applicant picks one of them, and only them.
  await setApprovers(admin, { refund: [role('support-supervisor')] });
  const offered = (
    await send(agent, 'GET', `/approvals/approverPreview?itemId=${refund.id}`)
  ).body.data.approvers.map((entry: Body) => entry.id);
  expect(offered).toEqual(expect.arrayContaining([lead.user.id, boss.user.id]));
  expect(offered).not.toContain(other.user.id);
  const pickable = (
    (
      await send(
        agent,
        'GET',
        `/approvalApprovers?limit=500&itemId=${refund.id}`,
      )
    ).body.data as Body[]
  ).map((entry) => entry.id);
  expect(pickable.sort()).toEqual([...offered].sort());
  const unpicked = await send(agent, 'POST', '/approvals', {
    ticketId: ticket.id,
    itemId: refund.id,
    description: '几位里选一位',
    submit: true,
  });
  expect(reasons(unpicked.body)).toEqual([['approverId', 'APPROVER_REQUIRED']]);
  const outsider = await send(agent, 'POST', '/approvals', {
    ticketId: ticket.id,
    itemId: refund.id,
    description: '选了设置以外的人',
    approverId: other.user.id,
    submit: true,
  });
  expect(reasons(outsider.body)).toEqual([
    ['approverId', 'APPROVER_NOT_CONFIGURED'],
  ]);
  const picked = await send(agent, 'POST', '/approvals', {
    ticketId: ticket.id,
    itemId: refund.id,
    description: '选了设置里的一位',
    approverId: lead.user.id,
    submit: true,
  });
  expect(picked.body.data).toMatchObject({
    status: 'pending',
    approver: { id: lead.user.id },
    approverSource: 'manual',
  });

  // Nobody set and no choice: submitting asks for an approver.
  await setApprovers(admin, {});
  const lonely = await send(agent, 'POST', '/approvals', {
    ticketId: ticket.id,
    itemId: refund.id,
    description: '没有设置',
    submit: true,
  });
  expect(reasons(lonely.body)).toEqual([['approverId', 'APPROVER_REQUIRED']]);
  // Firing `submit` directly gives the same reasons.
  const unassigned = (
    await send(agent, 'POST', '/approvals', {
      ticketId: ticket.id,
      itemId: refund.id,
    })
  ).body.data;
  const fired = await fire(agent, unassigned.id, 'submit');
  expect(fired.status).toBe(400);
  expect(reasons(fired.body)).toEqual([
    ['description', 'DESCRIPTION_REQUIRED'],
    ['approverId', 'APPROVER_REQUIRED'],
  ]);

  // The views: what the caller decides, what they applied for, everything.
  const decides = (await send(boss, 'GET', '/approvals?view=approver')).body;
  expect(decides.data.map((row: Body) => row.id)).toEqual([draft.id]);
  // A row names whose request it is: its ticket's company.
  expect(decides.data[0].ticket.company).toMatchObject({
    name: expect.stringMatching(/^审批客户/u),
    logo: null,
  });
  expect(
    (
      await send(
        agent,
        'GET',
        // The old prefix still finds it: it is in people's messages and notes.
        `/approvals?view=mine&q=${encodeURIComponent(`AP-${draft.number}`)}`,
      )
    ).body.data.map((row: Body) => row.id),
  ).toEqual([draft.id]);
  expect(
    (
      await send(
        agent,
        'GET',
        `/approvals?view=mine&q=${encodeURIComponent(`A-${draft.number}`)}`,
      )
    ).body.data.map((row: Body) => row.id),
  ).toEqual([draft.id]);
  expect(
    (
      await send(
        agent,
        'GET',
        `/approvals?view=all&q=${encodeURIComponent(`NS-${ticket.number}`)}`,
      )
    ).body.meta.total,
  ).toBeGreaterThanOrEqual(2);
});

test('drafts are deleted by their applicant or a supervisor, and submitted ones stay', async ({
  testApp,
}) => {
  const { agent, other, lead, ticket, refund } = await world(testApp);
  const start = async (session: Session) =>
    (
      await send(session, 'POST', '/approvals', {
        ticketId: ticket.id,
        itemId: refund.id,
        description: '草稿',
        approverId: (session === lead ? agent : lead).user.id,
      })
    ).body.data;
  const own = await start(agent);
  const leads = await start(lead);
  expect(
    (await send(other, 'DELETE', `/approvals/${own.id}`)).body.error.reason,
  ).toBe('APPROVAL_DELETE_DENIED');
  expect((await send(agent, 'DELETE', `/approvals/${own.id}`)).status).toBe(
    204,
  );
  expect((await send(agent, 'GET', `/approvals/${own.id}`)).status).toBe(404);
  expect(
    (await send(agent, 'DELETE', `/approvals/${leads.id}`)).body.error.reason,
  ).toBe('APPROVAL_DELETE_DENIED');

  const submitted = await start(agent);
  await fire(agent, submitted.id, 'submit');
  const late = await send(lead, 'DELETE', `/approvals/${submitted.id}`);
  expect([late.status, late.body.error.reason]).toEqual([
    409,
    'APPROVAL_NOT_DRAFT',
  ]);
  expect(
    (
      await send(agent, 'PATCH', `/approvals/${submitted.id}`, {
        version: 2,
        description: 'x',
      })
    ).body.error,
  ).toMatchObject({
    reason: 'RECORD_CHANGED',
    metadata: { record: { id: submitted.id, status: 'pending' } },
  });
  // The lead decides it, and deletes any draft.
  expect(
    (await fire(lead, submitted.id, 'approve', { comment: '同意' })).body.data
      .state,
  ).toBe('approved');
  expect((await send(lead, 'DELETE', `/approvals/${leads.id}`)).status).toBe(
    204,
  );
});

test('approval items are fixed and approvers are workflow parameters; agents read the items and the people they may choose', async ({
  testApp,
  connection,
}) => {
  const {
    admin,
    agent,
    lead,
    nobody,
    customerId,
    ticket,
    leadTicket,
    refund,
    discount,
  } = await world(testApp);
  // Items: fixed in code, readable with `create`, and nothing writes them.
  expect((await send(agent, 'GET', '/approvalItems')).status).toBe(200);
  expect((await send(nobody, 'GET', '/approvalItems')).status).toBe(403);
  expect(
    (await send(lead, 'POST', '/approvalItems', { name: 'x' })).status,
  ).toBe(404);
  expect(
    (await send(lead, 'DELETE', `/approvalItems/${refund.id}`)).status,
  ).toBe(404);
  expect(
    (await send(lead, 'GET', '/approvalItems')).body.data.map(
      (entry: Body) => entry.key,
    ),
  ).toEqual(['refund', 'discount', 'extendService', 'outOfScope', 'other']);
  // One the seed that fixed them disabled, as it does what an administrator had added, can't be chosen any more.
  const setDiscount = (enabled: boolean) =>
    connection.query
      .updateTable('approvalItems')
      .set({ enabled })
      .where('id', '=', discount.id)
      .execute();
  await setDiscount(false);
  expect(
    (await send(agent, 'GET', '/approvalItems?enabled=true')).body.data.some(
      (entry: Body) => entry.id === discount.id,
    ),
  ).toBe(false);
  expect(
    (
      await send(agent, 'POST', '/approvals', {
        ticketId: ticket.id,
        itemId: discount.id,
      })
    ).body.error.reason,
  ).toBe('ITEM_DISABLED');
  await setDiscount(true);

  // Approvers: the approval workflow's parameters, changed with the workflow settings; what they can name is listed
  // for that setting only.
  expect((await send(agent, 'GET', '/approvalApproverOptions')).status).toBe(
    403,
  );
  const named = (
    (await send(admin, 'GET', '/approvalApproverOptions?q=lead')).body
      .data as Body[]
  ).map((entry) => entry.id);
  expect(named).toEqual(
    expect.arrayContaining([
      'role:support-agent',
      'role:support-supervisor',
      `user:${lead.user.id}`,
    ]),
  );
  expect(named).not.toContain(`user:${customerId}`);
  expect(named).not.toContain('role:member');
  expect(
    (
      await send(
        admin,
        'GET',
        `/approvalApproverOptions?ids=${encodeURIComponent(
          `user:${lead.user.id},role:support-agent`,
        )}`,
      )
    ).body.data.map((entry: Body) => entry.id),
  ).toEqual(['role:support-agent', `user:${lead.user.id}`]);
  const group = (
    (await send(admin, 'GET', '/workflows/approvals')).body.data
      .parameterGroups as Body[]
  ).find((entry) => entry.key === 'approvers');
  expect(group.fields.refund).toMatchObject({ type: 'object' });
  expect(
    (
      await send(admin, 'PUT', '/workflows/approvals/parameters/approvers', {
        revision: group.revision,
        requestId: randomUUID(),
        values: {
          ...Object.fromEntries(ITEM_KEYS.map((key) => [key, []])),
          refund: [{ group: 1, type: 'team', referenceId: 'x' }],
        },
      })
    ).body.error.reason,
  ).toBe('CONFIGURATION_INVALID');

  // Approver candidates: staff only, never a portal account; the caller only when the approvers setting asks.
  const candidates = async (session: Session, query = '') =>
    (
      (await send(session, 'GET', `/approvalApprovers?limit=500${query}`)).body
        .data as Body[]
    ).map((entry) => entry.id);
  const forAgent = await candidates(agent);
  expect(forAgent).toContain(lead.user.id);
  expect(forAgent).not.toContain(agent.user.id);
  expect(forAgent).not.toContain(customerId);
  // Only whoever may decide approvals: a colleague without that permission is no candidate.
  expect(forAgent).not.toContain(nobody.user.id);
  expect(await candidates(admin, '&includeSelf=true')).toContain(admin.user.id);
  expect((await send(nobody, 'GET', '/approvalApprovers')).status).toBe(403);
  const assignees = (
    (await send(lead, 'GET', '/supportAssignees?limit=500')).body.data as Body[]
  ).map((entry) => entry.id);
  expect(assignees).not.toContain(customerId);

  // Ticket options: the tickets the caller handles, which for an agent is every ticket.
  const options = (
    (await send(agent, 'GET', `/approvalTicketOptions?q=${ticket.number}`)).body
      .data as Body[]
  ).map((entry) => entry.id);
  expect(options).toEqual([ticket.id]);
  expect(
    (
      (
        await send(
          agent,
          'GET',
          `/approvalTicketOptions?q=NS-${leadTicket.number}`,
        )
      ).body.data as Body[]
    ).length,
  ).toBe(1);
});

test('approver history shows who saved each selection, newest first', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, 'historyagent', ['support-agent']);
  const lead = await person(testApp, admin, 'historylead', [
    'support-supervisor',
  ]);
  const path = '/workflows/approvals/parameters/approvers/history';
  const first = await setApprovers(admin, { refund: [user(lead.user.id)] });
  const second = await setApprovers(lead, {
    refund: [role('support-supervisor')],
  });

  expect((await send(agent, 'GET', path)).status).toBe(403);
  const history = await send(lead, 'GET', path);
  expect(history.status).toBe(200);
  expect(history.body.data.slice(0, 2)).toMatchObject([
    {
      revision: second,
      actor: { id: lead.user.id },
      values: { refund: [{ group: 1, ...role('support-supervisor') }] },
    },
    {
      revision: first,
      actor: { id: admin.user.id },
      values: { refund: [{ group: 1, ...user(lead.user.id) }] },
    },
  ]);
  const unknown = await send(
    lead,
    'GET',
    '/workflows/approvals/parameters/unknown/history',
  );
  expect(unknown.status).toBe(404);
  expect(unknown.body.error.reason).toBe('PARAMETER_GROUP_NOT_FOUND');
});

test('workflow management lists the approvals lifecycle and its executions', async ({
  testApp,
}) => {
  const { agent, lead, ticket, refund } = await world(testApp);
  const approval = (
    await send(agent, 'POST', '/approvals', {
      ticketId: ticket.id,
      itemId: refund.id,
      description: '流程',
      approverId: lead.user.id,
      submit: true,
    })
  ).body.data;
  const catalog = await send(lead, 'GET', '/workflows');
  expect(catalog.body.data.map((w: Body) => w.name)).toEqual([
    'tickets',
    'tasks',
    'approvals',
  ]);
  const executions = await send(
    lead,
    'GET',
    `/workflows/approvals/executions?q=AP-${approval.number}`,
  );
  expect(executions.body.data).toMatchObject([
    {
      recordId: approval.id,
      number: approval.number,
      state: 'pending',
      ownerId: lead.user.id,
    },
  ]);
});

test('the approvals list sorts by number and by status, and refuses an unknown sort', async ({
  testApp,
}) => {
  const { agent, lead, ticket, refund } = await world(testApp);
  const create = async (submit: boolean) => {
    const created = await send(agent, 'POST', '/approvals', {
      ticketId: ticket.id,
      itemId: refund.id,
      description: '排序',
      approverId: lead.user.id,
      submit,
    });
    expect(created.status).toBe(201);
    return created.body.data as Body;
  };
  const pending = await create(true);
  const draft = await create(false);
  const ids = async (query: string) =>
    (
      (
        await send(
          agent,
          'GET',
          `/approvals?view=mine&ticketId=${ticket.id}&${query}`,
        )
      ).body.data as Body[]
    ).map((row) => row.id);
  expect(draft.number).toBeGreaterThan(pending.number);
  expect(await ids('sort=number&order=asc')).toEqual([pending.id, draft.id]);
  expect(await ids('sort=number&order=desc')).toEqual([draft.id, pending.id]);
  // Stored codes: `draft` before `pending`.
  expect(await ids('sort=status&order=asc')).toEqual([draft.id, pending.id]);
  expect(await ids('sort=status&order=desc')).toEqual([pending.id, draft.id]);
  expect((await send(agent, 'GET', '/approvals?sort=item')).status).toBe(400);
  expect((await send(agent, 'GET', '/approvals?sort=applicant')).status).toBe(
    400,
  );
});

test('the seed gives agents and supervisors their approval grants', async ({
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
    resource: { type: 'page', id: 'support.approvals' },
    actions: [{ action: 'access' }],
  };
  const settings = (id: string) => ({
    resource: { type: 'resource', id },
    actions: [{ action: 'read' }, { action: 'update' }],
  });
  expect(grants['support-agent']).toEqual(
    expect.arrayContaining([
      page,
      resourceGrant(approvalsResource, {
        view: { approvals: all },
        create: {},
        decide: { approvals: 'support.approvalsAssigned' },
        delete: { approvals: 'support.approvalsApplied' },
      }),
    ]),
  );
  expect(JSON.stringify(grants['support-agent'])).not.toContain(
    'support.approvalRules',
  );
  expect(grants['support-supervisor']).toEqual(
    expect.arrayContaining([
      page,
      resourceGrant(approvalsResource, {
        view: { approvals: all },
        create: {},
        decide: { approvals: 'support.approvalsAssigned' },
        delete: { approvals: all },
      }),
    ]),
  );
  for (const removed of ['support.approvalItems', 'support.approvalRules'])
    expect(grants['support-supervisor']).not.toContainEqual(settings(removed));
});

test('the seed that fixes the items in code undoes what an administrator changed, and keeps what is in use', async ({
  testApp,
  connection,
}) => {
  await world(testApp);
  const now = new Date();
  await connection.query
    .updateTable('approvalItems')
    .set({ name: '改过的名字', sort: 99, enabled: false })
    .where('key', '=', 'refund')
    .execute();
  await connection.query
    .insertInto('approvalItems')
    .values({
      id: 'approval-item-added',
      key: 'custom-added',
      name: '加急服务',
      builtIn: false,
      sort: 60,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    })
    .execute();

  await (
    fixedApprovalItems as unknown as {
      run: (context: { query: typeof connection.query }) => Promise<void>;
    }
  ).run({ query: connection.query });

  const rows = await connection.query
    .selectFrom('approvalItems')
    .select(['key', 'name', 'sort', 'enabled'])
    .where('key', 'in', ['refund', 'custom-added'])
    .execute();
  const row = (key: string) => rows.find((item) => item.key === key);
  expect(row('refund')).toMatchObject({ name: null, sort: 10 });
  expect(Boolean(row('refund')?.enabled)).toBe(true);
  expect(row('custom-added')).toMatchObject({ name: '加急服务' });
  expect(Boolean(row('custom-added')?.enabled)).toBe(false);
  await connection.query
    .deleteFrom('approvalItems')
    .where('id', '=', 'approval-item-added')
    .execute();
});

test('a draft moves to another ticket the applicant handles, and says so in its history; one withdrawn stays', async ({
  testApp,
}) => {
  const { agent, other, ticket, refund } = await world(testApp);
  const second = (
    await send(agent, 'POST', '/tickets', {
      title: '另一张工单',
      companyId: ticket.company.id,
      contactId: ticket.contact.id,
      ownerId: agent.user.id,
    })
  ).body.data;
  const draft = (
    await send(agent, 'POST', '/approvals', {
      ticketId: ticket.id,
      itemId: refund.id,
      description: '挂错了工单',
      approverId: other.user.id,
    })
  ).body.data;
  const moved = await send(agent, 'PATCH', `/approvals/${draft.id}`, {
    version: draft.version,
    ticketId: second.id,
  });
  expect(moved.status).toBe(200);
  expect(moved.body.data.ticket.id).toBe(second.id);
  expect(moved.body.data.activities).toEqual([
    expect.objectContaining({
      action: 'ticketChanged',
      from: { id: ticket.id, number: ticket.number, title: ticket.title },
      to: { id: second.id, number: second.number, title: second.title },
    }),
  ]);

  // Submitted and withdrawn, its history is on the second ticket: it stays there.
  const submitted = await send(agent, 'PATCH', `/approvals/${draft.id}`, {
    version: moved.body.data.version,
    submit: true,
  });
  expect(submitted.body.data.status).toBe('pending');
  const withdrawn = await fire(agent, draft.id, 'withdraw');
  expect(withdrawn.body.data.state).toBe('withdrawn');
  const current = (await send(agent, 'GET', `/approvals/${draft.id}`)).body
    .data;
  const locked = await send(agent, 'PATCH', `/approvals/${draft.id}`, {
    version: current.version,
    ticketId: ticket.id,
  });
  expect(locked.status).toBe(400);
  expect(locked.body.error.fieldViolations[0]).toMatchObject({
    field: 'ticketId',
    reason: 'TICKET_LOCKED',
  });
});
