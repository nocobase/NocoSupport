import { randomUUID } from 'node:crypto';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { userAdministrationServiceToken as accountsToken } from '@nocobase/app-plugin-authentication';
import {
  mailServiceToken,
  type MailService,
} from '@nocobase/app-plugin-mail/server';
import type { MailMessage, MailComposeInput } from '@nocobase/app-plugin-mail';
import { serverFileRepositoryManagerToken } from '@nocobase/app-plugin-file/server';
import {
  apiDocsToken,
  findUndeclaredApiRoutes,
  findApiDocumentSchemaProblems,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect, vi } from 'vitest';
import { createStandaloneServer } from '../../server/standalone.js';
import { supportMailToken } from '../../server/providers/support-mail.js';
import { SupportMailService } from '../../server/providers/support-mail/service.js';
import { lifecycleRuntimeToken } from '../../server/providers/lifecycles.js';
import {
  mailSubject,
  type IncomingMail,
} from '../../server/providers/support-mail/contracts.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});
type Session = Awaited<ReturnType<typeof signIn>>;
const key = () => `${Date.now()}.${randomUUID()}`;
async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
  operationKey = key(),
) {
  const response = await session.fetch(path, {
    method,
    headers: {
      origin: 'http://localhost',
      'content-type': 'application/json',
      'Idempotency-Key': operationKey,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: (await response.json()) as any };
}
let n = 0;
async function world(
  testApp: Parameters<typeof signIn>[0],
  options: { ack?: boolean; enabled?: boolean } = {},
) {
  vi.restoreAllMocks();
  const num = ++n;
  const container = testApp.application.container;
  const database = container.resolve(databaseManagerToken);
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const company = (
    await send(admin, 'POST', '/companies', {
      name: `Mail company ${num}`,
      ownerId: admin.user.id,
    })
  ).body.data;
  const customerEmail = `customer-${num}@example.test`;
  const contact = (
    await send(admin, 'POST', '/contacts', {
      companyId: company.id,
      name: `Customer ${num}`,
      email: customerEmail,
      ownerId: admin.user.id,
    })
  ).body.data;
  expect(contact?.id).toBeTruthy();
  const serviceUser = await container
    .resolve(accountsToken)
    .createServiceAccount({ name: `Mail service ${num}` });
  const accountId = `account-${num}`;
  const mailboxAddress = `support-${num}@example.test`;
  const incoming: IncomingMail[] = [];
  const sent: MailComposeInput[] = [];
  const submissions: any[] = [];
  let failSend = false;
  const mock = {
    listProviders: vi.fn(async () => []),
    startSync: vi.fn(async () => ({ id: 'sync', status: 'running' })),
    listMessages: vi.fn(async (_ctx, input) => {
      const ordered = [
        ...new Map(
          incoming.map((item) => [item.message.id, item.message]),
        ).values(),
      ].sort(
        (a, b) =>
          (b.receivedAt ?? b.sentAt ?? '').localeCompare(
            a.receivedAt ?? a.sentAt ?? '',
          ) || b.id.localeCompare(a.id),
      );
      const after = input.cursor
        ? (JSON.parse(input.cursor) as [string, string])
        : undefined;
      const available = ordered.filter(
        (m) =>
          !after ||
          (m.receivedAt ?? m.sentAt ?? '') < after[0] ||
          ((m.receivedAt ?? m.sentAt ?? '') === after[0] && m.id < after[1]),
      );
      const items = available.slice(0, input.limit);
      const last = items.at(-1);
      return {
        items,
        nextCursor:
          available.length > items.length && last
            ? JSON.stringify([last.receivedAt ?? last.sentAt ?? '', last.id])
            : undefined,
      };
    }),
    getMessage: vi.fn(
      async (_ctx, _accountId, id) =>
        incoming.find((item) => item.message.id === id)?.message,
    ),
    connectAccount: vi.fn(async (ctx, input) => ({
      id: accountId,
      userId: ctx.actorId,
      address: input.address,
      provider: input.provider,
      status: 'active',
    })),
    startAuthorization: vi.fn(async () => ({
      authorizationUrl: 'https://provider.example.test/authorize',
      state: 'test-state',
    })),
    listAccounts: vi.fn(async () => [
      {
        id: accountId,
        userId: serviceUser.id,
        provider: { type: 'imap-smtp', name: 'test' },
        address: mailboxAddress,
        status: 'active',
      },
    ]),
    listIdentities: vi.fn(async () => [
      {
        id: `identity-${num}`,
        accountId,
        address: mailboxAddress,
        canSend: true,
      },
    ]),
    updateIdentity: vi.fn(async (_ctx, input) => ({
      ...input,
      address: mailboxAddress,
      canSend: true,
    })),
    sendMessage: vi.fn(async (_ctx, input: MailComposeInput) => {
      sent.push(input);
      if (failSend) throw new Error('Response lost');
      const result = {
        id: `submission-${randomUUID()}`,
        accountId,
        status: 'accepted',
        providerMessageId: `sent-${randomUUID()}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        canRetry: false,
      };
      submissions.push(result);
      return result;
    }),
    listSubmissionsPage: vi.fn(async () => ({
      items: submissions,
      total: submissions.length,
    })),
    retrySubmission: vi.fn(async (_ctx, id) => {
      const result = submissions.find((s) => s.id === id);
      if (result.status !== 'failed' || !result.canRetry)
        throw new Error('Not eligible');
      result.status = 'pending';
      return result;
    }),
    getAttachment: vi.fn(async () => ({
      fileName: 'message.txt',
      contentType: 'text/plain',
      stream: new Blob(['mail attachment']).stream(),
    })),
    uploadAttachment: vi.fn(async () => ({ id: `upload-${randomUUID()}` })),
  } as unknown as MailService;
  const service = new SupportMailService(
    database,
    () => container.resolve(lifecycleRuntimeToken),
    mock,
    container.resolve(serverFileRepositoryManagerToken),
  );
  const resolve = container.resolve.bind(container);
  vi.spyOn(container, 'resolve').mockImplementation(((token: unknown) =>
    token === supportMailToken
      ? service
      : token === mailServiceToken
        ? mock
        : resolve(token as never)) as typeof container.resolve);
  const config = {
    serviceUserId: serviceUser.id,
    accountId,
    identityId: `identity-${num}`,
    displayName: 'Customer Support',
    enabled: options.enabled ?? true,
    acknowledge: options.ack ?? false,
  };
  const created = await send(admin, 'POST', '/supportMailboxes', config);
  expect(created.status).toBe(200);
  const mailbox = created.body.data;
  const message = (overrides: Partial<MailMessage> = {}) => {
    const id = randomUUID();
    const item: IncomingMail = {
      ready: true,
      message: {
        id,
        accountId,
        providerMessageId: `provider-${id}`,
        internetMessageId: `<${id}@example.test>`,
        folderIds: ['inbox'],
        labelIds: [],
        from: { address: customerEmail },
        to: [{ address: mailboxAddress }],
        cc: [],
        bcc: [],
        subject: 'Help with login',
        receivedAt: new Date(Date.now() + incoming.length).toISOString(),
        read: false,
        starred: false,
        draft: false,
        hasAttachments: false,
        todo: false,
        replyTo: [],
        references: [],
        text: 'Please help',
        attachments: [],
        ...overrides,
      },
    };
    incoming.push(item);
    return item;
  };
  const poll = () => service.poll(accountId);
  const rows = (table: string, filter: Record<string, string> = {}) =>
    database
      .connection()
      .repository(table)
      .findMany({
        filter,
        ...(table === 'supportMailMessages'
          ? { sort: (s) => [s.field('createdAt').asc(), s.field('id').asc()] }
          : {}),
      });
  return {
    admin,
    company,
    contact,
    serviceUser,
    mailbox,
    config,
    database,
    service,
    mock,
    incoming,
    sent,
    submissions,
    message,
    poll,
    rows,
    container,
    accountId,
    customerEmail,
    mailboxAddress,
    setFailSend: (value: boolean) => {
      failSend = value;
    },
  };
}

test('declares APIs; anonymous and ordinary users cannot use mail administration', async ({
  testApp,
  request,
}) => {
  expect(findUndeclaredApiRoutes(testApp.application)).toEqual([]);
  const doc = await testApp.application.container
    .resolve(apiDocsToken)
    .getDocument();
  expect(findApiDocumentSchemaProblems(doc)).toEqual([]);
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const username = `ordinary${randomUUID().slice(0, 8)}`;
  expect(
    (
      await send(admin, 'POST', '/users', {
        username,
        email: `${username}@example.test`,
        name: 'Ordinary',
        password: 'Support-test-123!',
        roleScopes: { app: [] },
      })
    ).status,
  ).toBe(201);
  const ordinary = await signIn(testApp, {
    username,
    password: 'Support-test-123!',
  });
  for (const [method, path] of [
    ['GET', '/supportMailboxes'],
    ['POST', '/supportMailboxes'],
    ['PUT', '/supportMailboxes/missing'],
    ['GET', '/supportMailboxes/accounts'],
    ['GET', '/supportMailboxes/serviceUsers'],
    ['POST', '/supportMailboxes/serviceUsers'],
    ['GET', '/supportMailboxes/defaults'],
    ['POST', '/pendingMail/missing/retry'],
    ['POST', '/supportMailboxes/connect'],
    ['POST', '/supportMailboxes/authorize'],
    ['GET', '/pendingMail'],
    ['GET', '/pendingMail/missing'],
    ['POST', '/pendingMail/missing/claim'],
    ['POST', '/pendingMail/missing/ignore'],
    ['GET', '/tickets/missing/mail'],
    ['POST', '/tickets/missing/mail/missing/retry'],
    ['POST', '/tickets/missing/merge'],
  ]) {
    expect((await request(path!, { method })).status, `${method} ${path}`).toBe(
      401,
    );
    const response = await send(
      ordinary,
      method!,
      path!,
      method === 'GET' ? undefined : {},
    );
    expect(response.status, `${method} ${path}`).toBe(403);
  }
});

test('a known sender creates one email ticket; replay and an idle sweep do not write', async ({
  testApp,
}) => {
  const w = await world(testApp, { ack: true });
  const mail = w.message();
  await w.poll();
  const messages = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  expect(messages).toHaveLength(1);
  expect(messages[0]!.state).toBe('processed');
  const ticket = (
    await w.rows('tickets', { id: String(messages[0]!.ticketId) })
  )[0]!;
  expect(ticket).toMatchObject({
    source: 'email',
    contactId: w.contact.id,
    companyId: w.company.id,
  });
  expect(w.sent).toHaveLength(1);
  expect(w.sent[0]).toMatchObject({
    subject: `[#${ticket.number}] Help with login`,
    text: `We received your message. Your ticket number is #${ticket.number}.`,
    inReplyToMessageId: mail.message.id,
    identityId: w.config.identityId,
  });
  expect(w.mock.updateIdentity).toHaveBeenLastCalledWith(
    { actorId: w.serviceUser.id },
    expect.objectContaining({ displayName: 'Customer Support' }),
  );
  w.message({
    ...mail.message,
    id: randomUUID(),
    providerMessageId: 'duplicate-provider-copy',
    internetMessageId: mail.message.internetMessageId!.replace(/[<>]/g, ''),
  });
  await w.poll();
  expect(
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id }),
  ).toHaveLength(1);
  const before = await w.rows('supportMailboxes', { id: w.mailbox.id });
  await w.poll();
  expect(await w.rows('supportMailboxes', { id: w.mailbox.id })).toEqual(
    before,
  );
  expect(w.sent).toHaveLength(1);
  expect(
    (await send(w.admin, 'GET', '/tickets?source=email')).body.data.map(
      (r: any) => r.id,
    ),
  ).toContain(ticket.id);
});

test('unknown senders wait for claim, can create a contact, and ignored mail stays ignored', async ({
  testApp,
}) => {
  const w = await world(testApp);
  w.message({ from: { address: 'stranger@example.test' } });
  await w.poll();
  const [pending] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  expect(pending?.state).toBe('pending');
  expect(pending?.ticketId).toBeNull();
  const operationKey = key();
  const claim = () =>
    send(
      w.admin,
      'POST',
      `/pendingMail/${pending!.id}/claim`,
      { companyId: w.company.id, name: 'Stranger' },
      operationKey,
    );
  expect((await claim()).status).toBe(200);
  vi.mocked(w.mock.getMessage).mockClear();
  expect((await claim()).status).toBe(200);
  expect(w.mock.getMessage).not.toHaveBeenCalled();
  expect(
    await w.rows('contacts', { email: 'stranger@example.test' }),
  ).toHaveLength(1);
  expect(
    (await w.rows('supportMailMessages', { id: String(pending!.id) }))[0]!
      .state,
  ).toBe('processed');
  const ignored = w.message({ from: { address: 'ignore@example.test' } });
  await w.poll();
  const row = (
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id })
  ).find((m) => m.messageId === ignored.message.id)!;
  expect(
    (await send(w.admin, 'POST', `/pendingMail/${row.id}/ignore`, {})).status,
  ).toBe(200);
  w.incoming.push(ignored);
  await w.poll();
  expect(
    (await w.rows('supportMailMessages', { id: String(row.id) }))[0]!.state,
  ).toBe('ignored');
});

test('HTML-only mail keeps its complete visible body as plain text', async ({
  testApp,
}) => {
  const w = await world(testApp, { ack: true });
  const saved = await send(
    w.admin,
    'PUT',
    `/supportMailboxes/${w.mailbox.id}`,
    { ...w.config, locale: 'zh-CN', ackZh: '您的编号 #{{number}}' },
  );
  expect(saved.status).toBe(200);
  const message = w.message({
    text: undefined,
    preview: 'Short preview',
    html: '<html><head><style>.private { color:red }</style></head><body><p>Hello &amp; welcome</p><p>Full content beyond preview.</p><script>alert(1)</script></body></html>',
  });
  await w.poll();
  const [link] = await w.rows('supportMailMessages', {
    messageId: message.message.id,
  });
  const [entry] = await w.rows('ticketEntries', { id: String(link!.entryId) });
  expect(entry!.content).toContain('Hello & welcome');
  expect(entry!.content).toContain('Full content beyond preview.');
  expect(entry!.content).not.toMatch(/alert|<p>|color:red/);
  const [ticket] = await w.rows('tickets', { id: String(link!.ticketId) });
  expect(w.sent[0]!.text).toBe(`您的编号 #${ticket!.number}`);
});

test('thread headers and ticket numbers append; a stranger cannot inject into a ticket', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const first = w.message();
  await w.poll();
  const [link] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const ticketId = String(link!.ticketId);
  w.message({
    inReplyTo: first.message.internetMessageId,
    references: [first.message.internetMessageId!],
    subject: 'Re: login',
  });
  await w.poll();
  const ticket = (await w.rows('tickets', { id: ticketId }))[0]!;
  w.message({ subject: `[#${ticket.number}] no headers` });
  await w.poll();
  expect(
    await w.rows('ticketEntries', { ticketId, type: 'customerMessage' }),
  ).toHaveLength(3);
  const otherContact = (
    await send(w.admin, 'POST', '/contacts', {
      companyId: w.company.id,
      name: 'Other',
      email: `other-${n}@example.test`,
      ownerId: w.admin.user.id,
    })
  ).body.data;
  w.message({
    from: { address: otherContact.email },
    inReplyTo: first.message.internetMessageId,
  });
  await w.poll();
  expect(
    (await w.rows('supportMailMessages', { mailboxId: w.mailbox.id })).at(-1)
      ?.state,
  ).toBe('pending');
  expect(
    await w.rows('ticketEntries', { ticketId, type: 'customerMessage' }),
  ).toHaveLength(3);
});

test('a synced sent copy maps the provider Message-ID for header-only replies', async ({
  testApp,
}) => {
  const w = await world(testApp, { ack: true });
  w.message();
  await w.poll();
  const [original] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const sentId = '<provider-confirmation@example.test>';
  w.message({
    from: { address: w.mailboxAddress },
    providerMessageId: w.submissions[0].providerMessageId,
    internetMessageId: sentId,
  });
  await w.poll();
  w.message({
    subject: 'Re: Help with login',
    inReplyTo: sentId,
    references: [sentId],
  });
  await w.poll();
  const rows = await w.rows('supportMailMessages', { mailboxId: w.mailbox.id });
  expect(rows).toHaveLength(3);
  expect(new Set(rows.map((r) => r.ticketId))).toEqual(
    new Set([original!.ticketId]),
  );
  expect(
    await w.rows('ticketEntries', {
      ticketId: String(original!.ticketId),
      type: 'customerMessage',
    }),
  ).toHaveLength(2);
  expect(w.sent).toHaveLength(1);
});

test('public sender and subject fields filter automatic mail, bounces and self mail', async ({
  testApp,
}) => {
  const w = await world(testApp);
  w.message({ subject: 'Automatic reply: On leave' });
  w.message({ from: { address: 'mailer-daemon@example.test' } });
  w.message({ subject: 'Delivery Status Notification (Failure)' });
  w.message({ from: { address: 'noreply@example.test' } });
  w.message({ from: { address: w.mailboxAddress } });
  await w.poll();
  expect(
    (await w.rows('supportMailMessages', { mailboxId: w.mailbox.id })).map(
      (r) => r.state,
    ),
  ).toEqual(Array(5).fill('ignored'));
  w.message({ subject: 'Please help with email delivery' });
  await w.poll();
  expect(
    (await w.rows('supportMailMessages', { mailboxId: w.mailbox.id })).filter(
      (r) => r.state === 'processed',
    ),
  ).toHaveLength(1);
});

test('deferred bodies remain visible and later public content completion creates exactly one ticket', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const deferred = w.message({ contentStatus: 'deferred', text: undefined });
  w.message({ subject: 'Other complete message' });
  await w.poll();
  let rows = await w.rows('supportMailMessages', { mailboxId: w.mailbox.id });
  const retry = rows.find((r) => r.messageId === deferred.message.id)!;
  expect(retry).toMatchObject({
    state: 'retry',
    reason: 'MAIL_CONTENT_INCOMPLETE',
    ticketId: null,
  });
  expect(rows.filter((r) => r.state === 'processed')).toHaveLength(1);
  expect(
    (
      await send(w.admin, 'POST', `/pendingMail/${retry.id}/claim`, {
        contactId: w.contact.id,
      })
    ).status,
  ).toBe(400);
  deferred.message = {
    ...deferred.message,
    contentStatus: 'complete',
    text: 'Full content',
  };
  await w.poll();
  await w.poll();
  rows = await w.rows('supportMailMessages', { mailboxId: w.mailbox.id });
  expect(rows).toHaveLength(2);
  expect(rows.every((r) => r.state === 'processed')).toBe(true);
  expect(
    (
      await w.rows('ticketEntries', {
        ticketId: String(rows.find((r) => r.id === retry.id)!.ticketId),
        type: 'customerMessage',
      })
    )[0]!.content,
  ).toBe('Full content');
});

test('Cc contacts become followers; public replies send, notes do not; attachment bytes go both ways', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const cc = (
    await send(w.admin, 'POST', '/contacts', {
      companyId: w.company.id,
      name: 'Follower',
      email: `follower-${n}@example.test`,
      ownerId: w.admin.user.id,
    })
  ).body.data;
  w.message({
    cc: [{ address: cc.email }, { address: cc.email }],
    hasAttachments: true,
    attachments: [
      {
        id: 'file-1',
        fileName: 'message.txt',
        contentType: 'text/plain',
        size: 15,
      },
    ],
  });
  await w.poll();
  const [link] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const ticketId = String(link!.ticketId);
  expect(await w.rows('supportMailFollowers', { ticketId })).toHaveLength(1);
  const files = await w.rows('supportFiles', {
    ownerId: String(link!.entryId),
  });
  expect(files).toHaveLength(1);
  const detail = (await send(w.admin, 'GET', `/tickets/${ticketId}`)).body.data;
  const entries = (await send(w.admin, 'GET', `/tickets/${ticketId}/entries`))
    .body.data;
  const attachment = entries.find((e: any) => e.id === link!.entryId).files[0];
  const download = await w.admin.fetch(
    `http://localhost${attachment.contentUrl}`,
  );
  expect(download.status).toBe(200);
  expect(await download.text()).toBe('mail attachment');
  expect(detail.source).toBe('email');
  expect(
    (
      await send(w.admin, 'POST', `/tickets/${ticketId}/entries`, {
        type: 'note',
        content: 'Private',
      })
    ).status,
  ).toBe(201);
  expect(w.sent).toHaveLength(0);
  expect(
    (await w.rows('tickets', { id: ticketId }))[0]!.firstRespondedAt,
  ).toBeNull();
  const form = new FormData();
  form.append(
    'file',
    new File(['outbound bytes'], 'reply.txt', { type: 'text/plain' }),
  );
  const upload = await w.admin.fetch('/supportFiles/uploadOne', {
    method: 'POST',
    headers: { origin: 'http://localhost' },
    body: form,
  });
  const uploaded = (await upload.json()) as any;
  expect(upload.status).toBe(201);
  expect(
    (
      await send(w.admin, 'POST', `/tickets/${ticketId}/entries`, {
        type: 'reply',
        content: 'Try again',
        fileIds: [uploaded.data.record.id],
      })
    ).status,
  ).toBe(201);
  expect(w.sent).toHaveLength(1);
  expect(w.sent[0]!.cc).toEqual([{ address: cc.email }]);
  expect(w.sent[0]!.attachmentIds).toHaveLength(1);
  expect(w.mock.uploadAttachment).toHaveBeenCalledOnce();
});

test('attachment failure rolls back business writes, retains a retry record, and replays safely', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const item = w.message({
    attachments: [
      { id: 'file-1', fileName: 'message.txt', contentType: 'text/plain' },
    ],
    hasAttachments: true,
  });
  vi.mocked(w.mock.getAttachment).mockRejectedValueOnce(
    new Error('Download unavailable'),
  );
  await w.poll();
  const [row] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  expect(row).toMatchObject({ state: 'retry', ticketId: null });
  await w.poll();
  expect(
    (await w.rows('supportMailMessages', { messageId: item.message.id }))[0]!
      .state,
  ).toBe('processed');
  expect(
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id }),
  ).toHaveLength(1);
});

test('a permanently failing attachment does not block another message and can be retried independently', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const bad = w.message({
    attachments: [
      { id: 'bad', fileName: 'message.txt', contentType: 'text/plain' },
    ],
    hasAttachments: true,
  });
  const good = w.message({ subject: 'Healthy message' });
  vi.mocked(w.mock.getAttachment).mockRejectedValue(
    new Error('Permanent download failure'),
  );
  await w.poll();
  await w.poll();
  const rows = await w.rows('supportMailMessages', { mailboxId: w.mailbox.id });
  const failed = rows.find((r) => r.messageId === bad.message.id)!;
  expect(failed).toMatchObject({ state: 'retry', ticketId: null });
  expect(rows.find((r) => r.messageId === good.message.id)).toMatchObject({
    state: 'processed',
  });
  vi.mocked(w.mock.getAttachment).mockResolvedValue({
    fileName: 'message.txt',
    contentType: 'text/plain',
    stream: new Blob(['recovered']).stream(),
  });
  const result = await send(
    w.admin,
    'POST',
    `/pendingMail/${failed.id}/retry`,
    {},
  );
  expect(result.status).toBe(200);
  expect(
    (await w.rows('supportMailMessages', { id: String(failed.id) }))[0]!.state,
  ).toBe('processed');
  expect(
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id }),
  ).toHaveLength(2);
});

test('replaying an old mailbox configuration or conflicting input does not roll back the native sender name', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const oldKey = key();
  const original = { ...w.config, displayName: 'Name A' };
  expect(
    (
      await send(
        w.admin,
        'PUT',
        `/supportMailboxes/${w.mailbox.id}`,
        original,
        oldKey,
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await send(w.admin, 'PUT', `/supportMailboxes/${w.mailbox.id}`, {
        ...w.config,
        displayName: 'Name B',
      })
    ).status,
  ).toBe(200);
  const calls = vi.mocked(w.mock.updateIdentity).mock.calls.length;
  expect(
    (
      await send(
        w.admin,
        'PUT',
        `/supportMailboxes/${w.mailbox.id}`,
        original,
        oldKey,
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await send(
        w.admin,
        'PUT',
        `/supportMailboxes/${w.mailbox.id}`,
        { ...original, displayName: 'Name C' },
        oldKey,
      )
    ).status,
  ).toBe(409);
  expect(w.mock.updateIdentity).toHaveBeenCalledTimes(calls);
  expect(w.mock.updateIdentity).toHaveBeenLastCalledWith(
    { actorId: w.serviceUser.id },
    expect.objectContaining({ displayName: 'Name B' }),
  );
  expect(
    (await w.rows('supportMailboxes', { id: w.mailbox.id }))[0]!.displayName,
  ).toBe('Name B');
});

test('mailbox administrators can create and choose dedicated service identities without granting them a role', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const created = await send(
    w.admin,
    'POST',
    '/supportMailboxes/serviceUsers',
    { name: 'Shared mail identity' },
  );
  expect(created.status).toBe(200);
  const options = await send(
    w.admin,
    'GET',
    '/supportMailboxes/serviceUsers?q=Shared',
  );
  expect(options.status).toBe(200);
  expect(options.body.data).toContainEqual({
    id: created.body.data.id,
    name: 'Shared mail identity',
  });
  expect(
    (await send(w.admin, 'GET', '/supportMailboxes/defaults')).status,
  ).toBe(200);
});

test('native message and attachment reads complete outside the business transaction when claiming', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const message = w.message({
    from: { address: 'claim-read@example.test' },
    hasAttachments: true,
    attachments: [
      { id: 'native-file', fileName: 'native.txt', contentType: 'text/plain' },
    ],
  });
  vi.mocked(w.mock.getMessage).mockImplementation(async () => {
    await w.database
      .connection()
      .repository('user')
      .findOne({ filter: { id: w.serviceUser.id } });
    return message.message;
  });
  vi.mocked(w.mock.getAttachment).mockImplementation(async () => {
    await w.database
      .connection()
      .repository('user')
      .findOne({ filter: { id: w.serviceUser.id } });
    return {
      fileName: 'native.txt',
      contentType: 'text/plain',
      stream: new Blob(['native bytes']).stream(),
    };
  });
  await w.poll();
  const [row] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  expect(row!.state).toBe('pending');
  expect(
    (
      await send(w.admin, 'POST', `/pendingMail/${row!.id}/claim`, {
        companyId: w.company.id,
        name: 'Native reader',
      })
    ).status,
  ).toBe(200);
  expect(
    (await w.rows('supportMailMessages', { id: String(row!.id) }))[0]!.state,
  ).toBe('processed');
});

test('a lost send response retains the same compose key and files; unknown and partial outcomes use Mail eligibility', async ({
  testApp,
}) => {
  const w = await world(testApp, { ack: true });
  w.setFailSend(true);
  w.message();
  await w.poll();
  const [link] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const ticketId = String(link!.ticketId);
  const [delivery] = await w.rows('supportMailDeliveries', { ticketId });
  expect(delivery!.error).toBe('MAIL_SUBMIT_UNCERTAIN');
  w.setFailSend(false);
  await w.service.retry(String(delivery!.id));
  expect(w.sent).toHaveLength(2);
  expect(w.sent[1]).toEqual(w.sent[0]);
  w.submissions[0].status = 'unknown';
  const view = await w.service.deliveryStatuses(ticketId);
  expect(view[0]!.status).toBe('unknown');
  expect(view[0]!.canRetry).toBe(false);
  await expect(w.service.retry(String(delivery!.id))).rejects.toMatchObject({
    reason: 'MAIL_RETRY_NOT_ELIGIBLE',
  });
  w.submissions[0].status = 'accepted';
  w.submissions[0].error = {
    code: 'SMTP_RECIPIENTS_REJECTED',
    retryable: false,
    rejectedRecipients: ['rejected@example.test'],
  };
  expect((await w.service.deliveryStatuses(ticketId))[0]).toMatchObject({
    status: 'accepted',
    error: 'SMTP_RECIPIENTS_REJECTED',
    canRetry: false,
  });
  w.submissions[0].status = 'failed';
  w.submissions[0].canRetry = true;
  const operationKey = key();
  const retry = () =>
    send(
      w.admin,
      'POST',
      `/tickets/${ticketId}/mail/${delivery!.id}/retry`,
      {},
      operationKey,
    );
  expect((await retry()).status).toBe(200);
  expect((await retry()).status).toBe(200);
  expect(w.mock.retrySubmission).toHaveBeenCalledOnce();
});

test('completed tickets reopen within their window; closed tickets retain mail for a person', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const first = w.message();
  await w.poll();
  const [link] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const ticketId = String(link!.ticketId);
  const runtime = w.container.resolve(lifecycleRuntimeToken);
  await runtime.fire('tickets', ticketId, 'complete', {
    actor: { id: w.admin.user.id },
    requestId: randomUUID(),
  });
  w.message({ inReplyTo: first.message.internetMessageId });
  await w.poll();
  expect((await w.rows('tickets', { id: ticketId }))[0]!.status).toBe('open');
  await runtime.fire('tickets', ticketId, 'complete', {
    actor: { id: w.admin.user.id },
    requestId: randomUUID(),
  });
  const [closed] = await w.rows('ticketSubstatuses', { key: 'closed' });
  await w.database
    .connection()
    .repository('tickets')
    .updateOne({
      filter: { id: ticketId },
      values: { substatusId: String(closed!.id) },
    });
  w.message({ inReplyTo: first.message.internetMessageId });
  await w.poll();
  expect((await w.rows('tickets', { id: ticketId }))[0]!.status).toBe('done');
  expect(
    (await w.rows('supportMailMessages', { mailboxId: w.mailbox.id })).at(-1),
  ).toMatchObject({ state: 'pending', reason: 'MAIL_TICKET_CLOSED' });
});

test('merging moves messages and routes later mail to the target, while preserving a closed source', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const original = w.message();
  await w.poll();
  w.message({ subject: 'Same problem, new mail' });
  await w.poll();
  const links = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const targetId = String(links[0]!.ticketId);
  const sourceId = String(links[1]!.ticketId);
  const operationKey = key();
  const merge = () =>
    send(
      w.admin,
      'POST',
      `/tickets/${sourceId}/merge`,
      { targetId },
      operationKey,
    );
  expect((await merge()).status).toBe(200);
  expect((await merge()).status).toBe(200);
  expect((await w.rows('tickets', { id: sourceId }))[0]).toMatchObject({
    status: 'done',
    mergedIntoId: targetId,
  });
  expect(
    await w.rows('ticketEntries', {
      ticketId: targetId,
      type: 'customerMessage',
    }),
  ).toHaveLength(2);
  w.message({ inReplyTo: original.message.internetMessageId });
  await w.poll();
  expect(
    await w.rows('ticketEntries', {
      ticketId: targetId,
      type: 'customerMessage',
    }),
  ).toHaveLength(3);
  expect(
    (await send(w.admin, 'POST', `/tickets/${targetId}/merge`, { targetId }))
      .status,
  ).toBe(400);
});

test('enable uses a provider-date boundary; disable blocks consumption and sends; re-enable skips disabled-period mail', async ({
  testApp,
}) => {
  const w = await world(testApp, { enabled: false });
  w.message({ receivedAt: '2020-01-01T00:00:00Z' });
  expect(
    (
      await send(w.admin, 'PUT', `/supportMailboxes/${w.mailbox.id}`, {
        ...w.config,
        enabled: true,
      })
    ).status,
  ).toBe(200);
  await w.poll();
  expect(
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id }),
  ).toHaveLength(0);
  w.message();
  await w.poll();
  expect(
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id }),
  ).toHaveLength(1);
  expect(
    (
      await send(w.admin, 'PUT', `/supportMailboxes/${w.mailbox.id}`, {
        ...w.config,
        enabled: false,
      })
    ).status,
  ).toBe(200);
  const disabled = w.message({ receivedAt: '2021-01-01T00:00:00Z' });
  vi.mocked(w.mock.startSync).mockClear();
  await w.poll();
  expect(w.mock.startSync).not.toHaveBeenCalled();
  expect(
    (
      await send(w.admin, 'PUT', `/supportMailboxes/${w.mailbox.id}`, {
        ...w.config,
        enabled: true,
      })
    ).status,
  ).toBe(200);
  await w.poll();
  expect(
    (await w.rows('supportMailMessages', { mailboxId: w.mailbox.id })).find(
      (r) => r.messageId === disabled.message.id,
    ),
  ).toBeUndefined();
  expect(mailSubject(1001, 'Re: [#1001] help')).toBe('[#1001] help');
});

test('consumption is bounded to 100 messages per sweep and idle consumption performs no writes', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const client = await w.database.connection().client<{
    on(event: string, listener: (query: { sql: string }) => void): void;
    off(event: string, listener: (query: { sql: string }) => void): void;
  }>();
  const statements: string[] = [];
  const observe = (query: { sql: string }) => {
    statements.push(query.sql);
  };
  client.on('query', observe);
  try {
    await w.poll();
    expect(statements.filter((sql) => /^select/i.test(sql))).toHaveLength(2);
    expect(
      statements.filter((sql) => /^(insert|update|delete|begin)/i.test(sql)),
    ).toHaveLength(0);
  } finally {
    client.off('query', observe);
  }
  for (let i = 0; i < 101; i++)
    w.message({ from: { address: `pending-${i}@example.test` } });
  await w.poll();
  expect(
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id }),
  ).toHaveLength(100);
  await w.poll();
  expect(
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id }),
  ).toHaveLength(101);
  const list = await send(w.admin, 'GET', '/pendingMail?pageSize=10');
  expect(list.status).toBe(200);
  expect(list.body.data).toHaveLength(10);
  expect(list.body.data[0]).toHaveProperty('subject');
  expect(list.body.data[0]).not.toHaveProperty('snapshot');
  expect(
    (await send(w.admin, 'GET', `/pendingMail/${list.body.data[0].id}`)).body
      .data,
  ).toHaveProperty('snapshot');
});

test('public pagination resumes after restart and revisits mail inserted ahead of the saved cursor', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const base = Date.now() + 1000;
  for (let i = 0; i < 102; i++)
    w.message({
      receivedAt: new Date(base + i).toISOString(),
      from: { address: `page-${i}@example.test` },
    });
  await w.poll();
  const [saved] = await w.rows('supportMailboxes', { id: w.mailbox.id });
  expect(saved!.cursor).toBeTruthy();
  expect(
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id }),
  ).toHaveLength(100);
  const late = w.message({
    receivedAt: new Date(base + 500).toISOString(),
    from: { address: 'late@example.test' },
  });
  const restarted = new SupportMailService(
    w.database,
    () => w.container.resolve(lifecycleRuntimeToken),
    w.mock,
    w.container.resolve(serverFileRepositoryManagerToken),
  );
  await restarted.poll(w.accountId);
  expect(w.mock.listMessages).toHaveBeenLastCalledWith(
    { actorId: w.serviceUser.id },
    expect.objectContaining({
      accountIds: [w.accountId],
      cursor: saved!.cursor,
      limit: 100,
    }),
  );
  expect(
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id }),
  ).toHaveLength(102);
  expect(
    (await w.rows('supportMailboxes', { id: w.mailbox.id }))[0]!.cursor,
  ).toBeNull();
  await restarted.poll(w.accountId);
  const rows = await w.rows('supportMailMessages', { mailboxId: w.mailbox.id });
  expect(rows).toHaveLength(103);
  expect(rows.find((r) => r.messageId === late.message.id)?.state).toBe(
    'pending',
  );
  const before = (await w.rows('supportMailboxes', { id: w.mailbox.id }))[0]!
    .cursor;
  vi.mocked(w.mock.listMessages).mockRejectedValueOnce(
    new Error('Read failed'),
  );
  await expect(restarted.poll(w.accountId)).rejects.toThrow('Read failed');
  expect(
    (await w.rows('supportMailboxes', { id: w.mailbox.id }))[0],
  ).toMatchObject({ cursor: before, syncError: 'MAIL_SYNC_FAILED' });
  await restarted.poll(w.accountId);
  expect(
    (await w.rows('supportMailboxes', { id: w.mailbox.id }))[0]!.syncError,
  ).toBeNull();
});

test('demo removal clears all mail dependants and keeps unrelated tickets', async ({
  testApp,
}) => {
  const { clearDemo } = await import('../../server/support/demo/clear.js');
  const { track } = await import('../../server/support/demo/records.js');
  const { userManagementServiceToken } =
    await import('@nocobase/app-plugin-users/server/tokens');
  const w = await world(testApp, { ack: true });
  const real = (
    await send(w.admin, 'POST', '/tickets', {
      title: 'Keep this real ticket',
      companyId: w.company.id,
      contactId: w.contact.id,
      priority: 'normal',
    })
  ).body.data;
  expect(real.id).toBeTruthy();
  w.message({ cc: [{ address: w.customerEmail }] });
  await w.poll();
  const [link] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  w.message({ from: { address: 'pending-demo@example.test' } });
  await w.poll();
  await track(w.database.connection(), 'tickets', [String(link!.ticketId)]);
  await track(w.database.connection(), 'supportMailboxes', [w.mailbox.id]);
  await clearDemo({
    database: w.database,
    users: w.container.resolve(userManagementServiceToken),
    accounts: w.container.resolve(accountsToken),
    inApp: undefined,
    actorId: w.admin.user.id,
    progress: async () => undefined,
    warn: () => undefined,
  });
  for (const table of [
    'supportMailMessages',
    'supportMailThreads',
    'supportMailDeliveries',
  ])
    expect(await w.rows(table, { mailboxId: w.mailbox.id })).toHaveLength(0);
  expect(
    await w.rows('supportMailFollowers', { ticketId: String(link!.ticketId) }),
  ).toHaveLength(0);
  expect(await w.rows('tickets', { id: real.id })).toHaveLength(1);
});

test('mailbox connection derives a service actor, and ticket mail operations respect the handling scope', async ({
  testApp,
}) => {
  const w = await world(testApp, { ack: true });
  const accounts = await send(
    w.admin,
    'GET',
    `/supportMailboxes/accounts?serviceUserId=${w.serviceUser.id}`,
  );
  expect(accounts.status).toBe(200);
  expect(
    (
      await send(w.admin, 'POST', '/supportMailboxes/connect', {
        serviceUserId: w.serviceUser.id,
        provider: { type: 'imap-smtp', name: 'test' },
        address: w.mailboxAddress,
        password: 'synthetic-test-password',
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await send(w.admin, 'POST', '/supportMailboxes/authorize', {
        serviceUserId: w.serviceUser.id,
        provider: { type: 'gmail', name: 'google' },
      })
    ).status,
  ).toBe(200);
  expect(w.mock.startAuthorization).toHaveBeenCalledWith(
    { actorId: w.serviceUser.id },
    expect.objectContaining({
      redirectUri: 'http://localhost/main/mail/oauth/callback',
    }),
  );
  expect(
    (
      await send(w.admin, 'PUT', `/supportMailboxes/${w.mailbox.id}`, {
        ...w.config,
        serviceUserId: w.admin.user.id,
      })
    ).status,
  ).toBe(400);
  const username = `mailagent${n}`;
  const password = 'Support-test-123!';
  expect(
    (
      await send(w.admin, 'POST', '/users', {
        username,
        email: `${username}@example.test`,
        name: 'Scoped agent',
        password,
        roleScopes: { app: ['support-agent'] },
      })
    ).status,
  ).toBe(201);
  const agent = await signIn(testApp, { username, password });
  expect((await send(agent, 'GET', '/supportMailboxes')).status).toBe(403);
  expect((await send(agent, 'GET', '/pendingMail')).status).toBe(200);
  w.message();
  await w.poll();
  w.message({ subject: 'Another problem' });
  await w.poll();
  const links = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const sourceId = String(links[0]!.ticketId);
  const targetId = String(links[1]!.ticketId);
  await w.database
    .connection()
    .repository('tickets')
    .updateOne({
      filter: { id: sourceId },
      values: { ownerId: agent.user.id },
    });
  await w.database
    .connection()
    .repository('tickets')
    .updateOne({
      filter: { id: targetId },
      values: { ownerId: w.admin.user.id },
    });
  expect(
    (await send(agent, 'POST', `/tickets/${sourceId}/merge`, { targetId }))
      .status,
  ).toBe(403);
  expect(
    (await w.rows('tickets', { id: sourceId }))[0]!.mergedIntoId,
  ).toBeNull();
  const [delivery] = await w.rows('supportMailDeliveries', {
    ticketId: targetId,
  });
  expect(
    (
      await send(
        agent,
        'POST',
        `/tickets/${targetId}/mail/${delivery!.id}/retry`,
        {},
      )
    ).status,
  ).toBe(404);
  const view = await send(w.admin, 'GET', `/tickets/${sourceId}/mail`);
  expect(view.status).toBe(200);
  expect(view.body.data.deliveries).toHaveLength(1);
});

test('email merged into a manual ticket preserves source and carries replies while notes leave email SLA untouched', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const created = await send(w.admin, 'POST', '/tickets', {
    title: 'Manual investigation',
    companyId: w.company.id,
    contactId: w.contact.id,
    priority: 'normal',
  });
  expect(created.status).toBe(201);
  const targetId = String(created.body.data.id);
  const before = (await send(w.admin, 'GET', `/tickets/${targetId}`)).body.data;
  expect(before).toMatchObject({
    source: 'manual',
    portalVisible: false,
    hasMailThread: false,
  });
  const original = w.message();
  await w.poll();
  const [link] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  expect(
    (
      await send(w.admin, 'POST', `/tickets/${link!.ticketId}/merge`, {
        targetId,
      })
    ).status,
  ).toBe(200);
  const target = (await send(w.admin, 'GET', `/tickets/${targetId}`)).body.data;
  expect(target).toMatchObject({
    source: 'manual',
    portalVisible: false,
    hasMailThread: true,
  });
  expect(
    (
      await send(w.admin, 'POST', `/tickets/${targetId}/entries`, {
        type: 'note',
        content: 'Private diagnosis',
      })
    ).status,
  ).toBe(201);
  expect(w.sent).toHaveLength(0);
  expect(
    (await w.rows('tickets', { id: targetId }))[0]!.firstRespondedAt,
  ).toBeNull();
  expect(
    (
      await send(w.admin, 'POST', `/tickets/${targetId}/entries`, {
        type: 'reply',
        content: 'An email response from the manual target',
      })
    ).status,
  ).toBe(201);
  expect(w.sent).toHaveLength(1);
  expect(w.sent[0]).toMatchObject({
    to: [{ address: w.contact.email }],
    text: 'An email response from the manual target',
  });
  expect(
    await w.rows('supportMailDeliveries', { ticketId: targetId }),
  ).toHaveLength(1);
  expect(
    (await w.rows('tickets', { id: targetId }))[0]!.firstRespondedAt,
  ).not.toBeNull();
  w.message({ inReplyTo: original.message.internetMessageId });
  await w.poll();
  const waiting = (await w.rows('tickets', { id: targetId }))[0]!;
  expect(waiting.nextResponseStartedAt).not.toBeNull();
  expect(
    (
      await send(w.admin, 'POST', `/tickets/${targetId}/entries`, {
        type: 'note',
        content: 'Still private',
      })
    ).status,
  ).toBe(201);
  expect(
    (await w.rows('tickets', { id: targetId }))[0]!.nextResponseStartedAt,
  ).toEqual(waiting.nextResponseStartedAt);
  expect(w.sent).toHaveLength(1);
});

test('disabling a mailbox succeeds without updating an unavailable native identity', async ({
  testApp,
}) => {
  const w = await world(testApp);
  vi.mocked(w.mock.updateIdentity)
    .mockClear()
    .mockRejectedValue(new Error('Native identity unavailable'));
  const result = await send(
    w.admin,
    'PUT',
    `/supportMailboxes/${w.mailbox.id}`,
    { ...w.config, enabled: false },
  );
  expect(result.status).toBe(200);
  expect(result.body.data.enabled).toBe(false);
  expect(w.mock.updateIdentity).not.toHaveBeenCalled();
  expect(
    (await w.rows('supportMailboxes', { id: w.mailbox.id }))[0]!.enabled,
  ).toBe(false);
});
