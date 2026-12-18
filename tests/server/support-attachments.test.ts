import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { driveManagerToken } from '@nocobase/app-server/drive';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import {
  createAppTest,
  type AppTestContext,
} from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { expect, vi } from 'vitest';

import { defaultSupportApiLimits } from '../../server/config/support-api.js';
import { supportFilesToken } from '../../server/providers/files.js';
import { FILES_DISK } from '../../server/support/files.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    // The example service catalog: tickets need a default service.
    app: { publicOrigin: 'http://localhost', sampleData: true },
    supportApi: {
      ...defaultSupportApiLimits,
      pendingUploads: 3,
      pendingUploadMb: 1,
      uploadsPerMinute: 8,
    },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

type Session = Awaited<ReturnType<typeof signIn>>;
type TestApp = Parameters<typeof signIn>[0];
type Body = Record<string, any>;
type App = { container: { resolve<T>(token: unknown): T } };

const operationKey = () => `${Date.now()}.${randomUUID()}`;

const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44,
  0x52,
]);
const bytes = (text: string) => new TextEncoder().encode(text);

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

async function upload(
  session: Session,
  name: string,
  content: Uint8Array = PNG,
  type = 'image/png',
) {
  const form = new FormData();
  form.append('file', new File([content], name, { type }));
  const response = await session.fetch('/supportFiles/uploadOne', {
    method: 'POST',
    headers: { origin: 'http://localhost' },
    body: form,
  });
  const body = (await response.json()) as Body;
  return { status: response.status, body, record: body.data?.record as Body };
}

/** The bytes at a file's content URL, as this session (or nobody) gets them. */
async function download(
  testApp: TestApp,
  contentUrl: string,
  session?: Session,
) {
  const url = `http://localhost${contentUrl}`;
  const response = session
    ? await session.fetch(url)
    : await testApp.fetch(new Request(url));
  return {
    status: response.status,
    headers: response.headers,
    bytes: new Uint8Array(await response.arrayBuffer()),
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

async function customerOf(
  testApp: TestApp,
  lead: Session,
  company: Body,
  name: string,
) {
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name,
      email: `customer-${randomUUID().slice(0, 8)}@example.test`,
      companyId: company.id,
    })
  ).body.data;
  const portal = await send(lead, 'PATCH', `/contacts/${contact.id}`, {
    version: contact.version,
    portalAccess: true,
  });
  return signIn(testApp, {
    email: contact.email,
    password: portal.body.data.portal.initialPassword,
  });
}

let worlds = 0;

async function world(testApp: TestApp) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const agent = await person(testApp, admin, `fagent${n}`, ['support-agent']);
  const other = await person(testApp, admin, `fother${n}`, ['support-agent']);
  const lead = await person(testApp, admin, `flead${n}`, [
    'support-supervisor',
  ]);
  const nobody = await person(testApp, admin, `fnobody${n}`, []);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `附件客户${n}`,
      ownerId: lead.user.id,
    })
  ).body.data;
  const elsewhere = (
    await send(lead, 'POST', '/companies', {
      name: `别家${n}`,
      ownerId: lead.user.id,
    })
  ).body.data;
  return { admin, agent, other, lead, nobody, company, elsewhere };
}

test('declares every route and asks for a session', async ({
  app,
  request,
  testApp,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  for (const action of ['uploadOne', 'uploadMany', 'findOne', 'findMany'])
    expect(
      (
        await request(`/supportFiles/${action}`, {
          method: 'POST',
          headers: { origin: 'http://localhost' },
        })
      ).status,
    ).toBe(401);
  for (const path of ['/uploadPolicy', '/companies/x/files'])
    expect({ path, status: (await request(path)).status }).toEqual({
      path,
      status: 401,
    });
  expect(
    (
      await download(
        testApp,
        `${testApp.publicBasePath}/uploads/support/00000000-0000-4000-8000-000000000000.png`,
      )
    ).status,
  ).toBe(401);
});

async function uploadMany(session: Session, ...sizes: number[]) {
  const form = new FormData();
  for (const [i, size] of sizes.entries())
    form.append('file', new File([new Uint8Array(size)], `item-${i}.bin`));
  const response = await session.fetch('/supportFiles/uploadMany', {
    method: 'POST',
    headers: { origin: 'http://localhost' },
    body: form,
  });
  return { status: response.status, body: (await response.json()) as Body };
}

test('portal uploads share the live count and byte limits and refuse a whole batch', async ({
  app,
  testApp,
  connection,
}) => {
  const { lead, company } = await world(testApp);
  const customer = await customerOf(testApp, lead, company, 'Uploader');
  const other = await customerOf(testApp, lead, company, 'Colleague');
  const full = {
    status: 429,
    body: { error: { reason: 'PENDING_UPLOADS_FULL' } },
  };
  const first = await upload(customer, 'first.bin', new Uint8Array(512 * 1024));
  expect(first.status).toBe(201);
  const writes = vi.spyOn(
    app.container.resolve(driveManagerToken).use('local'),
    'putStream',
  );
  try {
    expect(
      await uploadMany(customer, 256 * 1024, 256 * 1024 + 1),
    ).toMatchObject(full);
    expect(await uploadMany(customer, 1, 1, 1)).toMatchObject(full);
    expect(writes).not.toHaveBeenCalled();
  } finally {
    writes.mockRestore();
  }
  const list = await send(customer, 'POST', '/supportFiles/findMany', {});
  expect(list.body.data).toMatchObject([{ id: first.record.id }]);
  const batch = await uploadMany(customer, 256 * 1024, 256 * 1024);
  expect(batch.status).toBe(201);
  expect(batch.body.data.records).toHaveLength(2);
  expect(await upload(customer, 'too-many.png')).toMatchObject(full);
  expect((await upload(other, 'separate.png')).status).toBe(201);

  const ticket = await send(customer, 'POST', '/portal/tickets', {
    title: 'Attachment quota',
    description: 'Report',
    fileIds: [first.record.id],
  });
  expect(ticket.status).toBe(201);
  expect(
    await upload(customer, 'large.bin', new Uint8Array(512 * 1024 + 1)),
  ).toMatchObject(full);
  expect((await upload(customer, 'last.png')).status).toBe(201);
  await connection.query
    .updateTable('supportFiles')
    .set({ createdAt: new Date(Date.now() - 25 * 3600_000) })
    .where('id', '=', batch.body.data.records[0].id)
    .execute();
  expect((await uploadMany(customer, 10)).status).toBe(201);
});

test('one rate window covers both portal upload actions before body parsing', async ({
  testApp,
}) => {
  const { lead, company } = await world(testApp);
  const customer = await customerOf(testApp, lead, company, 'Uploader');
  const other = await customerOf(testApp, lead, company, 'Colleague');
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(Date.now());
    for (let n = 0; n < 8; n++) {
      const action = n % 2 ? 'uploadOne' : 'uploadMany';
      expect(
        (await send(customer, 'POST', `/supportFiles/${action}`, {})).status,
      ).toBe(415);
    }
    for (const action of ['uploadOne', 'uploadMany']) {
      const response = await customer.fetch(`/supportFiles/${action}`, {
        method: 'POST',
        headers: { origin: 'http://localhost' },
      });
      expect(response.status).toBe(429);
      const retry = Number(response.headers.get('Retry-After'));
      expect(retry).toBeGreaterThan(0);
      expect(retry).toBeLessThanOrEqual(60);
      expect(await response.json()).toMatchObject({
        error: {
          reason: 'RATE_LIMITED',
          metadata: { limit: 'upload', retryAfterSeconds: retry },
        },
      });
    }
    expect((await uploadMany(other, 10)).status).toBe(201);
    vi.setSystemTime(Date.now() + 60_000);
    expect((await upload(customer, 'next.png')).status).toBe(201);
  } finally {
    vi.useRealTimers();
  }
});

test('portal closure and lost admission block uploads, metadata and even the uploader’s own pending bytes', async ({
  testApp,
  connection,
}) => {
  const { lead, company, agent } = await world(testApp);
  const customer = await customerOf(testApp, lead, company, 'Uploader');
  const file = await upload(customer, 'draft.png');
  expect(file.status).toBe(201);
  const { id, contentUrl } = file.record;
  const read = () => download(testApp, contentUrl, customer);
  expect((await read()).bytes).toEqual(PNG);
  expect(
    (await send(customer, 'POST', '/supportFiles/findOne', { filter: { id } }))
      .body.data,
  ).toMatchObject({ id });
  expect((await download(testApp, contentUrl, agent)).status).toBe(404);
  const denied = async (reason: string) => {
    const refusal = { status: 403, body: { error: { reason } } };
    expect(await upload(customer, 'draft.png')).toMatchObject(refusal);
    expect(await uploadMany(customer, 5, 6)).toMatchObject(refusal);
    for (const action of ['findOne', 'findMany', 'deleteOne'])
      expect(
        await send(customer, 'POST', `/supportFiles/${action}`, {
          filter: { id },
        }),
      ).toMatchObject(refusal);
    expect((await read()).status).toBe(404);
  };
  const settings = '/supportSettings/portal';
  const initial = await send(lead, 'GET', settings);
  const closed = await send(lead, 'PUT', settings, {
    version: initial.body.data.version,
    values: { enabled: false },
  });
  expect(closed.status).toBe(200);
  try {
    await denied('PORTAL_CLOSED');
    const staff = await upload(agent, 'staff.png');
    expect(staff.status).toBe(201);
    expect(
      (await download(testApp, staff.record.contentUrl, agent)).bytes,
    ).toEqual(PNG);
    expect((await uploadMany(agent, 1, 2, 3, 4)).status).toBe(201);
  } finally {
    expect(
      (
        await send(lead, 'PUT', settings, {
          version: closed.body.data.version,
          values: { enabled: true },
        })
      ).status,
    ).toBe(200);
  }
  expect((await read()).bytes).toEqual(PNG);
  // Simulate a still-valid session so authentication alone cannot account for the refusal.
  for (const change of [
    { portalAccess: false },
    { portalAccess: true, employed: false },
    { userId: null },
  ]) {
    await connection.query
      .updateTable('contacts')
      .set(change)
      .where('userId', '=', customer.user.id)
      .execute();
    await denied('PORTAL_ACCESS_DENIED');
  }
});

test('the multipart reader rejects chunked single uploads over 21 MiB and accepts larger batches', async ({
  testApp,
}) => {
  const { lead, company } = await world(testApp);
  const customer = await customerOf(testApp, lead, company, 'Uploader');
  const form = new FormData();
  form.append(
    'file',
    new File([new Uint8Array(21 * 1024 * 1024)], 'large.bin'),
  );
  const response = await customer.fetch('/supportFiles/uploadOne', {
    method: 'POST',
    headers: { origin: 'http://localhost', 'transfer-encoding': 'chunked' },
    body: form,
  });
  expect(response.status).toBe(413);
  expect(await response.json()).toMatchObject({
    error: { reason: 'BODY_TOO_LARGE' },
  });
  expect(
    (await send(customer, 'POST', '/supportFiles/findMany', {})).body.data,
  ).toEqual([]);
  const size = 11 * 1024 * 1024;
  expect((await uploadMany(lead, size, size)).status).toBe(201);
});

test('ticket files: sent with an entry, downloaded through the ticket, an internal note’s never by a customer', async ({
  app,
  testApp,
}) => {
  const { agent, other, lead, nobody, company, elsewhere } =
    await world(testApp);
  const customer = await customerOf(testApp, lead, company, '张三');
  const stranger = await customerOf(testApp, lead, elsewhere, '李四');

  // The customer submits a ticket with a screenshot.
  const screenshot = await upload(customer, '截图.png');
  expect(screenshot.body).toMatchObject({ data: expect.anything() });
  expect(screenshot.status).toBe(201);
  expect(screenshot.record).toMatchObject({
    filename: '截图.png',
    ext: 'png',
    mimeType: 'image/png',
    inline: true,
  });
  const submitted = await send(customer, 'POST', '/portal/tickets', {
    title: '打印机报错',
    description: '见截图',
    fileIds: [screenshot.record.id],
  });
  expect(submitted.status).toBe(201);
  const ticketId = submitted.body.data.id as string;
  expect(submitted.body.data.descriptionFiles).toMatchObject([
    { id: screenshot.record.id, filename: '截图.png' },
  ]);
  const staffTicket = (await send(agent, 'GET', `/tickets/${ticketId}`)).body
    .data;
  expect(staffTicket.descriptionFiles).toHaveLength(1);
  const read = await download(
    testApp,
    staffTicket.descriptionFiles[0].contentUrl,
    agent,
  );
  expect(read.status).toBe(200);
  expect(read.bytes).toEqual(PNG);
  expect(read.headers.get('content-disposition')).toMatch(/^attachment/);
  expect(read.headers.get('x-content-type-options')).toBe('nosniff');

  // A reply's files reach the customer; an internal note's never do.
  const forCustomer = await upload(
    agent,
    '说明.pdf',
    bytes('%PDF-1.4 test'),
    'application/pdf',
  );
  const internal = await upload(
    agent,
    '内部.txt',
    bytes('internal only'),
    'text/plain',
  );
  await send(lead, 'PATCH', `/tickets/${ticketId}`, {
    version: staffTicket.version,
    ownerId: agent.user.id,
  });
  expect(
    (
      await send(agent, 'POST', `/tickets/${ticketId}/entries`, {
        type: 'reply',
        content: '请看附件',
        fileIds: [forCustomer.record.id],
      })
    ).status,
  ).toBe(201);
  // A note with files and no text.
  const note = await send(agent, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'note',
    fileIds: [internal.record.id],
  });
  expect(note.status).toBe(201);
  const entries = (await send(agent, 'GET', `/tickets/${ticketId}/entries`))
    .body.data as Body[];
  const noteEntry = entries.find((entry) => entry.type === 'note')!;
  expect(noteEntry).toMatchObject({
    content: null,
    files: [{ id: internal.record.id, filename: '内部.txt' }],
  });
  const noteUrl = noteEntry.files[0].contentUrl as string;
  const replyUrl = entries.find((entry) => entry.type === 'reply')!.files[0]
    .contentUrl as string;

  const messages = (
    await send(customer, 'GET', `/portal/tickets/${ticketId}/messages`)
  ).body.data as Body[];
  expect(
    messages.flatMap((message) => message.files.map((f: Body) => f.id)),
  ).toEqual(expect.arrayContaining([forCustomer.record.id]));
  expect(JSON.stringify(messages)).not.toContain(internal.record.id);
  expect((await download(testApp, replyUrl, customer)).status).toBe(200);
  expect((await download(testApp, noteUrl, customer)).status).toBe(404);
  // While the portal is off its customers read none of its files either.
  const portal = await send(lead, 'GET', '/supportSettings/portal');
  const closed = await send(lead, 'PUT', '/supportSettings/portal', {
    version: portal.body.data.version,
    values: { enabled: false },
  });
  expect(closed.status).toBe(200);
  expect((await download(testApp, replyUrl, customer)).status).toBe(404);
  await send(lead, 'PUT', '/supportSettings/portal', {
    version: closed.body.data.version,
    values: { enabled: true },
  });
  expect((await download(testApp, replyUrl, customer)).status).toBe(200);
  expect((await download(testApp, noteUrl, agent)).status).toBe(200);
  // Another company's customer, someone without tickets, nobody signed in.
  expect((await download(testApp, replyUrl, stranger)).status).toBe(404);
  expect((await download(testApp, replyUrl, nobody)).status).toBe(404);
  expect((await download(testApp, replyUrl)).status).toBe(401);
  // A colleague who views tickets reads them too.
  expect((await download(testApp, noteUrl, other)).status).toBe(200);

  // A customer replies with a file only.
  const photo = await upload(
    customer,
    'photo.jpg',
    new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
    'image/jpeg',
  );
  const sent = await send(
    customer,
    'POST',
    `/portal/tickets/${ticketId}/messages`,
    {
      fileIds: [photo.record.id],
    },
  );
  expect(sent.status).toBe(201);

  // Only one's own, unattached uploads: never an attached file, nor someone else's; a failed send keeps the upload.
  const mine = await upload(agent, 'mine.png');
  const theirs = await upload(other, 'theirs.png');
  const refused = await send(agent, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '再来',
    fileIds: [mine.record.id, theirs.record.id],
  });
  expect(refused.status).toBe(400);
  expect(refused.body.error).toMatchObject({
    reason: 'FILE_NOT_ATTACHABLE',
    metadata: { fileIds: [theirs.record.id] },
  });
  for (const fileIds of [[forCustomer.record.id], [photo.record.id]])
    expect(
      (
        await send(agent, 'POST', `/tickets/${ticketId}/entries`, {
          type: 'reply',
          content: '换一个',
          fileIds,
        })
      ).body.error.reason,
    ).toBe('FILE_NOT_ATTACHABLE');
  const own = await mine;
  expect((await download(testApp, own.record.contentUrl, agent)).status).toBe(
    200,
  );
  expect(
    (await download(testApp, theirs.record.contentUrl, agent)).status,
  ).toBe(404);
  expect(
    (
      await send(agent, 'POST', `/tickets/${ticketId}/entries`, {
        type: 'reply',
        content: '重发',
        fileIds: [mine.record.id],
      })
    ).status,
  ).toBe(201);
  // Attached files cannot be deleted through the uploads either.
  const removed = await send(agent, 'POST', '/supportFiles/deleteOne', {
    filter: { id: mine.record.id },
  });
  expect(removed.status).not.toBe(200);
  expect(
    (
      await db(app)
        .query.selectFrom('supportFiles')
        .select('id')
        .where('id', '=', mine.record.id)
        .execute()
    ).length,
  ).toBe(1);
});

test('the upload policy: size, count, blocked and mislabelled types, never retryable', async ({
  testApp,
}) => {
  const { agent, lead } = await world(testApp);
  const policy = (await send(agent, 'GET', '/uploadPolicy')).body.data;
  expect(policy).toMatchObject({
    maxFileSize: 20 * 1024 * 1024,
    maxFiles: 10,
    unattachedRetentionHours: 24,
  });
  expect(policy.blockedExtensions).toEqual(
    expect.arrayContaining(['exe', 'svg']),
  );
  expect(policy.blockedExtensions).not.toContain('html');
  // The policy is fixed (no settings page since 2026-11-30): 20 MB a file, ten to a record.
  {
    const big = await upload(
      agent,
      'big.bin',
      new Uint8Array(20 * 1024 * 1024 + 1),
      'application/octet-stream',
    );
    expect(big.status).toBe(413);
    expect(big.body.error).toMatchObject({
      reason: 'FILE_TOO_LARGE',
      metadata: { retryable: false },
    });
    for (const [name, content, reason] of [
      ['setup.exe', bytes('whatever'), 'FILE_TYPE_BLOCKED'],
      ['logo.svg', bytes('<svg onload="x()"/>'), 'FILE_TYPE_BLOCKED'],
      [
        'fake.png',
        bytes('<html><script>alert(1)</script>'),
        'FILE_TYPE_MISMATCH',
      ],
      ['notes.txt', new Uint8Array([0x4d, 0x5a, 0x90, 0]), 'FILE_TYPE_BLOCKED'],
    ] as const) {
      const refused = await upload(
        agent,
        name,
        content,
        'application/octet-stream',
      );
      expect({
        name,
        status: refused.status,
        reason: refused.body.error?.reason,
      }).toEqual({
        name,
        status: 400,
        reason,
      });
    }
    // Nothing of a refused upload is kept.
    const left = await send(agent, 'POST', '/supportFiles/findMany', {});
    expect(
      (left.body.data as Body[]).some((file) =>
        ['setup.exe', 'fake.png', 'big.bin'].includes(file.filename),
      ),
    ).toBe(false);
    // Download only for what the page cannot preview.
    const archive = await upload(
      agent,
      'logs.zip',
      new Uint8Array([0x50, 0x4b, 3, 4]),
      'application/zip',
    );
    expect(archive.record).toMatchObject({
      mimeType: 'application/octet-stream',
      inline: false,
    });
    // A web page is accepted, and only ever downloaded.
    const page = await upload(
      agent,
      'report.html',
      bytes('<html><script>alert(1)</script></html>'),
      'text/html',
    );
    expect(page.record).toMatchObject({
      mimeType: 'application/octet-stream',
      inline: false,
    });
    // At most ten per entry.
    const ticket = (
      await send(lead, 'POST', '/companies', {
        name: `数量${randomUUID().slice(0, 4)}`,
        ownerId: lead.user.id,
      })
    ).body.data;
    const contact = (
      await send(lead, 'POST', '/contacts', {
        name: '王五',
        companyId: ticket.id,
      })
    ).body.data;
    const created = (
      await send(agent, 'POST', '/tickets', {
        title: '十一个附件',
        companyId: ticket.id,
        contactId: contact.id,
        ownerId: agent.user.id,
      })
    ).body.data;
    const eleven = await Promise.all(
      Array.from({ length: 11 }, (_, i) => upload(agent, `f${i}.png`)),
    );
    expect(
      (
        await send(agent, 'POST', `/tickets/${created.id}/entries`, {
          type: 'note',
          content: '太多了',
          fileIds: eleven.map((file) => file.record.id),
        })
      ).body.error.reason,
    ).toBe('TOO_MANY_ATTACHMENTS');
  }
});

test('task notes, approvals and companies keep their own files, read through their records', async ({
  app,
  testApp,
}) => {
  const { agent, other, lead, nobody, company } = await world(testApp);
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: '赵六',
      companyId: company.id,
    })
  ).body.data;
  const ticket = (
    await send(agent, 'POST', '/tickets', {
      title: '退款',
      companyId: company.id,
      contactId: contact.id,
      ownerId: agent.user.id,
    })
  ).body.data;

  // A task note.
  const task = (
    await send(agent, 'POST', '/tasks', {
      title: '核对账单',
      ownerId: agent.user.id,
    })
  ).body.data;
  const sheet = await upload(
    agent,
    '账单.xlsx',
    new Uint8Array([0x50, 0x4b, 3, 4]),
    'application/octet-stream',
  );
  expect(sheet.record).toMatchObject({ inline: true });
  expect(
    (
      await send(agent, 'POST', `/tasks/${task.id}/entries`, {
        type: 'note',
        fileIds: [sheet.record.id],
      })
    ).status,
  ).toBe(201);
  const noteFiles = (
    (await send(agent, 'GET', `/tasks/${task.id}/entries`)).body.data as Body[]
  ).find((entry) => entry.type === 'note')!.files as Body[];
  expect(noteFiles).toHaveLength(1);
  expect(
    (await download(testApp, noteFiles[0]!.contentUrl, other)).status,
  ).toBe(200);
  expect(
    (await download(testApp, noteFiles[0]!.contentUrl, nobody)).status,
  ).toBe(404);

  // A task's description: written with its files at creation, read through the task, let go with it.
  const picture = await upload(agent, '对账单.png');
  const described = await send(agent, 'POST', '/tasks', {
    title: '核对图片',
    ownerId: agent.user.id,
    description: `![对账单](attachment://${picture.record.id})`,
    fileIds: [picture.record.id],
  });
  expect(described.status).toBe(201);
  const descriptionFiles = described.body.data.descriptionFiles as Body[];
  expect(descriptionFiles.map((file) => file.id)).toEqual([picture.record.id]);
  expect(
    (await download(testApp, descriptionFiles[0]!.contentUrl, other)).status,
  ).toBe(200);
  expect(
    (await download(testApp, descriptionFiles[0]!.contentUrl, nobody)).status,
  ).toBe(404);
  // Another person's upload cannot be taken along.
  const othersUpload = await upload(other, '别人的.png');
  expect(
    (
      await send(agent, 'POST', '/tasks', {
        title: '借别人的文件',
        ownerId: agent.user.id,
        fileIds: [othersUpload.record.id],
      })
    ).body.error.reason,
  ).toBe('FILE_NOT_ATTACHABLE');
  expect(
    (await send(lead, 'DELETE', `/tasks/${described.body.data.id}`)).status,
  ).toBeLessThan(300);
  expect(
    (await download(testApp, descriptionFiles[0]!.contentUrl, other)).status,
  ).toBe(404);

  // An approval: the draft's set is edited by the applicant, fixed at submission, copied as new files.
  const items = (await send(lead, 'GET', '/approvalItems')).body.data as Body[];
  const refund = items.find((item) => item.key === 'refund')!;
  const first = await upload(
    agent,
    '发票.pdf',
    bytes('%PDF-1.7'),
    'application/pdf',
  );
  const second = await upload(
    agent,
    '合同.pdf',
    bytes('%PDF-1.7'),
    'application/pdf',
  );
  const draft = (
    await send(agent, 'POST', '/approvals', {
      ticketId: ticket.id,
      itemId: refund.id,
      description: '退款申请',
      approverId: lead.user.id,
      fileIds: [first.record.id],
    })
  ).body.data;
  expect(draft.files.map((file: Body) => file.id)).toEqual([first.record.id]);
  const edited = await send(agent, 'PATCH', `/approvals/${draft.id}`, {
    version: draft.version,
    fileIds: [second.record.id],
  });
  expect(edited.status).toBe(200);
  expect(edited.body.data.files.map((file: Body) => file.id)).toEqual([
    second.record.id,
  ]);
  // The file dropped from the draft is the uploader's again, to attach elsewhere or let expire.
  expect(
    (
      await db(app)
        .query.selectFrom('supportFiles')
        .select('ownerType')
        .where('id', '=', first.record.id)
        .executeTakeFirst()
    ).ownerType,
  ).toBeNull();
  const submitted = await send(agent, 'PATCH', `/approvals/${draft.id}`, {
    version: edited.body.data.version,
    submit: true,
  });
  expect(submitted.body.data.status).toBe('pending');
  expect(
    (
      await send(agent, 'PATCH', `/approvals/${draft.id}`, {
        version: submitted.body.data.version,
        fileIds: [],
      })
    ).status,
  ).toBe(409);
  const approvalFile = submitted.body.data.files[0] as Body;
  expect((await download(testApp, approvalFile.contentUrl, lead)).status).toBe(
    200,
  );
  expect(
    (await download(testApp, approvalFile.contentUrl, nobody)).status,
  ).toBe(404);
  // A company: staff only; added and deleted with `edit`.
  const brochure = await upload(
    lead,
    '资料.pdf',
    bytes('%PDF-1.3'),
    'application/pdf',
  );
  expect(
    (
      await send(nobody, 'POST', `/companies/${company.id}/files`, {
        fileIds: [brochure.record.id],
      })
    ).status,
  ).toBe(403);
  const added = await send(lead, 'POST', `/companies/${company.id}/files`, {
    fileIds: [brochure.record.id],
  });
  expect(added.status).toBe(201);
  const listed = (await send(lead, 'GET', `/companies/${company.id}/files`))
    .body.data;
  expect(listed).toMatchObject({
    files: [{ id: brochure.record.id }],
    can: { update: true },
  });
  const url = listed.files[0].contentUrl as string;
  expect((await download(testApp, url, lead)).status).toBe(200);
  expect((await download(testApp, url, nobody)).status).toBe(404);
  expect(
    (
      await send(
        lead,
        'DELETE',
        `/companies/${company.id}/files/${brochure.record.id}`,
      )
    ).status,
  ).toBe(204);
  expect((await download(testApp, url, lead)).status).toBe(404);
});

/** Keep the storage key so a missing row cannot hide an orphaned object. */
async function trackFile(
  { app, connection }: Pick<AppTestContext, 'app' | 'connection'>,
  id: string,
) {
  const disk = app.container.resolve(driveManagerToken).use(FILES_DISK);
  const read = () =>
    connection.query
      .selectFrom('supportFiles')
      .select(['key', 'ownerId', 'ownerType'])
      .where('id', '=', id)
      .executeTakeFirst();
  const row = await read();
  expect(row?.ownerId).toBeTruthy();
  const key = String(row!.key);
  expect(await disk.exists(key)).toBe(true);
  return async (present: boolean) => {
    expect(await read()).toEqual(present ? row : undefined);
    expect(await disk.exists(key)).toBe(present);
  };
}

async function rollBackDelete(
  connection: AppTestContext['connection'],
  session: Session,
  collection: string,
  id: string,
) {
  const stop = connection.onRepositoryMutation(
    { id: 'abort-delete', collections: [collection] },
    {
      inTransaction() {
        throw new Error('Abort deletion before commit');
      },
    },
  );
  try {
    expect((await send(session, 'DELETE', `/${collection}/${id}`)).status).toBe(
      500,
    );
  } finally {
    stop();
  }
  expect((await send(session, 'GET', `/${collection}/${id}`)).status).toBe(200);
}

test('deleting a company removes only its logo and documents after commit', async ({
  app,
  connection,
  request,
  testApp,
}) => {
  const { lead, agent, company, elsewhere } = await world(testApp);
  const path = `/companies/${company.id}`;
  const logo = (await upload(lead, 'logo.png')).record;
  expect(
    (await send(lead, 'PUT', `${path}/logo`, { fileId: logo.id })).status,
  ).toBe(200);
  const attach = async (id: string) => {
    const file = (await upload(lead, 'contract.png')).record;
    expect(
      (
        await send(lead, 'POST', `/companies/${id}/files`, {
          fileIds: [file.id],
        })
      ).status,
    ).toBe(201);
    return trackFile({ app, connection }, file.id);
  };
  const checkLogo = await trackFile({ app, connection }, logo.id);
  const checkDocument = await attach(company.id);
  const checkOther = await attach(elsewhere.id);

  expect((await request(path, { method: 'DELETE' })).status).toBe(401);
  expect((await send(agent, 'DELETE', path)).status).toBe(403);
  await rollBackDelete(connection, lead, 'companies', company.id);
  await checkLogo(true);
  await checkDocument(true);

  expect((await send(lead, 'DELETE', path)).status).toBe(204);
  await checkLogo(false);
  await checkDocument(false);
  await checkOther(true);
});

test('deleting a draft removes only its attachments after commit', async ({
  app,
  connection,
  request,
  testApp,
}) => {
  const { agent, lead, other, company } = await world(testApp);
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: 'Applicant',
      companyId: company.id,
    })
  ).body.data;
  const ticket = (
    await send(agent, 'POST', '/tickets', {
      title: 'Refund',
      companyId: company.id,
      contactId: contact.id,
      ownerId: agent.user.id,
    })
  ).body.data;
  const items = (await send(lead, 'GET', '/approvalItems')).body.data as Body[];
  const refund = items.find((item) => item.key === 'refund')!;
  const create = async (submit: boolean) => {
    const file = (await upload(agent, 'receipt.png')).record;
    const approval = (
      await send(agent, 'POST', '/approvals', {
        ticketId: ticket.id,
        itemId: refund.id,
        description: 'Refund request',
        approverId: lead.user.id,
        fileIds: [file.id],
        submit,
      })
    ).body.data;
    return {
      id: approval.id,
      check: await trackFile({ app, connection }, file.id),
    };
  };
  const draft = await create(false);
  const pending = await create(true);
  const path = `/approvals/${draft.id}`;
  expect((await request(path, { method: 'DELETE' })).status).toBe(401);
  expect((await send(other, 'DELETE', path)).status).toBe(403);
  expect((await send(agent, 'DELETE', `/approvals/${pending.id}`)).status).toBe(
    409,
  );
  await rollBackDelete(connection, agent, 'approvals', draft.id);
  await draft.check(true);

  expect((await send(agent, 'DELETE', path)).status).toBe(204);
  await draft.check(false);
  await pending.check(true);
});

test('the cleanup deletes what nobody attached, and attached files stay', async ({
  app,
  testApp,
}) => {
  const { agent, lead, company } = await world(testApp);
  const kept = await upload(agent, 'kept.png');
  await send(lead, 'POST', `/companies/${company.id}/files`, {
    fileIds: [(await upload(lead, 'company.png')).record.id],
  });

  // Older than the retention: deleted by the cleanup task; attached files stay.
  await db(app)
    .query.updateTable('supportFiles')
    .set({ createdAt: new Date(Date.now() - 25 * 3600_000) })
    .where('id', '=', kept.record.id)
    .execute();
  const deleted = await (app as App).container
    .resolve<{ cleanup(now?: Date): Promise<number> }>(supportFilesToken)
    .cleanup();
  expect(deleted).toBeGreaterThanOrEqual(1);
  expect(
    await db(app)
      .query.selectFrom('supportFiles')
      .select('id')
      .where('id', '=', kept.record.id)
      .execute(),
  ).toEqual([]);
  expect(
    (await send(lead, 'GET', `/companies/${company.id}/files`)).body.data.files,
  ).toHaveLength(1);
});

test('no permission set keeps the attachments settings item, gone with its page', async ({
  connection,
}) => {
  const row = await connection.query
    .selectFrom('authorizationPermissionSets')
    .select(['grants'])
    .where('key', '=', 'support-supervisor')
    .executeTakeFirst();
  let grants: unknown = row?.grants;
  while (typeof grants === 'string') grants = JSON.parse(grants);
  expect(JSON.stringify(grants)).not.toContain('support.attachments');
});

test('a company takes at most `maxFiles` per batch, not in total', async ({
  testApp,
}) => {
  const { lead, company } = await world(testApp);
  {
    const batch = async (count: number) =>
      send(lead, 'POST', `/companies/${company.id}/files`, {
        fileIds: (
          await Promise.all(
            Array.from({ length: count }, (_, i) => upload(lead, `p${i}.png`)),
          )
        ).map((file) => file.record.id),
      });
    expect((await batch(10)).status).toBe(201);
    expect((await batch(10)).status).toBe(201);
    expect((await batch(11)).body.error.reason).toBe('TOO_MANY_ATTACHMENTS');
    expect(
      (await send(lead, 'GET', `/companies/${company.id}/files`)).body.data
        .files,
    ).toHaveLength(20);
  }
});
