import { randomUUID } from 'node:crypto';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { userAdministrationServiceToken as accountsToken } from '@nocobase/app-plugin-authentication';
import { serverFileRepositoryManagerToken } from '@nocobase/app-plugin-file/server';
import {
  apiDocsToken,
  findUndeclaredApiRoutes,
  findApiDocumentSchemaProblems,
} from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { expect, vi } from 'vitest';
import { conversationOf } from '../../server/providers/support-agents/summary.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';
import {
  key,
  send,
  send as sendRequest,
  world,
} from '../helpers/support-mail-world.js';
import { SupportMailService } from '../../server/providers/support-mail/service.js';
import { lifecycleRuntimeToken } from '../../server/providers/lifecycles.js';
import { mailSubject } from '../../server/providers/support-mail/contracts.js';

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});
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
    ['GET', '/supportMailboxes/missing/syncRuns'],
    ['GET', '/supportMailboxes/missing/submissions'],
    ['POST', '/supportMailboxes/missing/syncRuns/missing/retry'],
    ['POST', '/supportMailboxes/missing/syncRuns/missing/cancel'],
    ['POST', '/supportMailboxes/missing/submissions/missing/retry'],
    ['POST', '/pendingMail/missing/retry'],
    ['POST', '/supportMailboxes/connect'],
    ['POST', '/supportMailboxes/authorize'],
    ['GET', '/pendingMail'],
    ['GET', '/pendingMail/mailboxes'],
    ['GET', '/pendingMail/missing'],
    ['GET', '/pendingMail/missing/attachments/missing'],
    ['GET', '/pendingMail/missing/body'],
    ['GET', '/tickets/missing/mail/bodies/missing'],
    ['POST', '/pendingMail/missing/restore'],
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

test('a mailbox lists what it took in and sent, as its service user, only its own account’s, and retries or cancels a run', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const at = (minutes: number) =>
    new Date(Date.now() - minutes * 60_000).toISOString();
  const run = (
    id: string,
    status: string,
    processed: number,
    minutes: number,
    accountId = w.accountId,
  ) => ({
    id,
    accountId,
    mode: 'incremental',
    phase: 'incremental',
    status,
    processedMessages: processed,
    createdAt: at(minutes),
    updatedAt: at(minutes),
  });
  w.syncRuns.push(
    run('r-latest', 'completed', 0, 1),
    // Checks that found nothing say nothing: only the latest of them is listed.
    run('r-empty', 'completed', 0, 2),
    run('r-failed', 'failed', 0, 3),
    run('r-took', 'completed', 4, 4),
    run('r-other', 'failed', 0, 5, 'another-account'),
  );
  const runs = await send(
    w.admin,
    'GET',
    `/supportMailboxes/${w.mailbox.id}/syncRuns`,
  );
  expect(runs.status).toBe(200);
  expect(runs.body.data.map((one: any) => one.id)).toEqual([
    'r-latest',
    'r-failed',
    'r-took',
  ]);
  expect(runs.body.data[0]).toMatchObject({ canManage: true, error: null });
  // Read as the mailbox's service user.
  expect((w.mock as any).listSyncRunsPage.mock.calls[0][0]).toEqual({
    actorId: w.serviceUser.id,
  });
  expect(
    (
      await send(
        w.admin,
        'POST',
        `/supportMailboxes/${w.mailbox.id}/syncRuns/r-failed/retry`,
        {},
      )
    ).status,
  ).toBe(204);
  expect(w.syncRuns.find((one) => one.id === 'r-failed').status).toBe(
    'pending',
  );
  // Another account's run is not this mailbox's.
  expect(
    (
      await send(
        w.admin,
        'POST',
        `/supportMailboxes/${w.mailbox.id}/syncRuns/r-other/cancel`,
        {},
      )
    ).status,
  ).toBe(404);

  w.submissions.push({
    id: 's-1',
    accountId: w.accountId,
    status: 'failed',
    recipients: [{ address: 'a@example.test' }, { address: 'b@example.test' }],
    subject: 'Never shown',
    error: {
      code: 'MAIL_PROVIDER_REQUEST_FAILED',
      category: 'transient',
      retryable: true,
    },
    canRetry: true,
    createdAt: at(1),
    updatedAt: at(1),
  });
  const sends = await send(
    w.admin,
    'GET',
    `/supportMailboxes/${w.mailbox.id}/submissions`,
  );
  expect(sends.status).toBe(200);
  expect(sends.body.data[0]).toEqual({
    id: 's-1',
    status: 'failed',
    recipientCount: 2,
    scheduledAt: null,
    error: {
      code: 'MAIL_PROVIDER_REQUEST_FAILED',
      category: 'transient',
      retryable: true,
    },
    createdAt: expect.any(String),
    updatedAt: expect.any(String),
    canRetry: true,
  });
  expect(JSON.stringify(sends.body)).not.toContain('Never shown');
  expect(
    (
      await send(
        w.admin,
        'POST',
        `/supportMailboxes/${w.mailbox.id}/submissions/s-1/retry`,
        {},
      )
    ).status,
  ).toBe(204);
  expect(w.submissions[0].status).toBe('pending');
});

test('a known sender creates one email ticket; replay and an idle sweep do not write', async ({
  testApp,
}) => {
  const w = await world(testApp, { ack: true });
  const stranger = `colleague-${w.num}@example.test`;
  const mail = w.message({
    from: { address: w.customerEmail, name: 'Li Lei' },
    // Copied to someone who is no contact, to the support mailbox itself, and to the sender again.
    cc: [
      { address: stranger.toUpperCase() },
      { address: w.mailboxAddress },
      { address: w.customerEmail },
    ],
    text: 'Please help\n\nI cannot sign in.',
  });
  await w.poll();
  const messages = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  expect(messages).toHaveLength(1);
  expect(messages[0]!.state).toBe('processed');
  // It opened its ticket on its own: nobody claimed it.
  expect(messages[0]).toMatchObject({
    outcome: 'created',
    processedById: null,
  });
  expect(messages[0]!.processedAt).toBeTruthy();
  const ticket = (
    await w.rows('tickets', { id: String(messages[0]!.ticketId) })
  )[0]!;
  expect(ticket).toMatchObject({
    source: 'email',
    contactId: w.contact.id,
    companyId: w.company.id,
  });
  // The customer asked for it: the timeline says they created it, not the mailbox's service account.
  expect(
    await w.rows('ticketEntries', { ticketId: ticket.id, action: 'created' }),
  ).toEqual([
    expect.objectContaining({
      actorType: 'customer',
      actorId: w.contact.userId ?? null,
    }),
  ]);
  expect(w.sent).toHaveLength(1);
  expect(w.sent[0]).toMatchObject({
    subject: `[#${ticket.number}] Help with login`,
    // As shipped, in English: the customer's language is not known here.
    text: expect.stringContaining(
      `We have received your message and opened ticket #${ticket.number} for it.`,
    ),
    inReplyToMessageId: mail.message.id,
    identityId: w.config.identityId,
    // Replying to all the mail was copied to, known contact or not; never to support itself or the sender twice.
    to: [{ address: w.customerEmail }],
    cc: [{ address: stranger }],
  });
  // The mail it answers is quoted beneath it: who wrote it, then its text.
  expect(w.sent[0].text).toContain(`Li Lei <${w.customerEmail}> · `);
  expect(w.sent[0].text).toMatch(/> Please help\n>\n> I cannot sign in\.$/u);
  expect(w.sent[0].html).toContain('<blockquote type="cite"');
  // The stranger stays a stranger: no contact, so later replies, going to known contacts alone, leave them out.
  expect(await w.rows('contacts', { email: stranger })).toHaveLength(0);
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

test('an attachment the upload policy refuses is left out, said so, and does not keep the mail out of its ticket', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const attachments = [
    { id: 'ok', fileName: 'notes.txt', contentType: 'text/plain', size: 15 },
    {
      id: 'blocked',
      fileName: 'setup.exe',
      contentType: 'application/octet-stream',
      size: 10,
    },
    {
      id: 'huge',
      fileName: 'dump.zip',
      contentType: 'application/zip',
      size: 2 * 1024 * 1024 * 1024,
    },
  ];
  // A stranger's mail waits: before anyone claims it, it says which attachments will be left out.
  w.message({
    from: { address: `stranger-${w.num}@example.test` },
    hasAttachments: true,
    attachments,
  });
  // A contact's mail goes in on its own.
  w.message({ hasAttachments: true, attachments });
  vi.mocked(w.mock.getAttachment).mockClear();
  await w.poll();
  const rows = await w.rows('supportMailMessages', { mailboxId: w.mailbox.id });
  const pending = rows.find((r) => r.state === 'pending')!;
  const detail = await send(w.admin, 'GET', `/pendingMail/${pending.id}`);
  expect(
    detail.body.data.files.map((f: { filename: string; refusal: string }) => [
      f.filename,
      f.refusal,
    ]),
  ).toEqual([
    ['notes.txt', null],
    ['setup.exe', 'FILE_TYPE_BLOCKED'],
    ['dump.zip', 'FILE_TOO_LARGE'],
  ]);
  const processed = rows.find((r) => r.state === 'processed')!;
  expect(processed.outcome).toBe('created');
  // Only what goes in is fetched, once for each mail.
  expect(
    vi.mocked(w.mock.getAttachment).mock.calls.map((call) => call[3]),
  ).toEqual(['ok', 'ok']);
  expect(
    await w.rows('supportFiles', { ownerId: String(processed.entryId) }),
  ).toHaveLength(1);
  const mail = (
    await send(w.admin, 'GET', `/tickets/${processed.ticketId}/mail`)
  ).body.data;
  expect(mail.refusedFiles).toEqual([
    {
      entryId: processed.entryId,
      files: [
        { name: 'setup.exe', reason: 'FILE_TYPE_BLOCKED' },
        { name: 'dump.zip', reason: 'FILE_TOO_LARGE' },
      ],
    },
  ]);
});

test('pending mail lists and serves attachments from object and JSON string snapshots', async ({
  testApp,
}) => {
  const w = await world(testApp);
  w.message({
    from: { address: 'files@example.test' },
    hasAttachments: true,
    attachments: [
      {
        id: 'file-1',
        fileName: 'Quote (final).pdf',
        contentType: 'application/pdf',
        size: 15,
      },
    ],
  });
  await w.poll();
  const [pending] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const checkAttachments = async () => {
    const detail = await send(w.admin, 'GET', `/pendingMail/${pending!.id}`);
    expect(detail.status).toBe(200);
    expect.soft(detail.body.data.files).toEqual([
      expect.objectContaining({
        id: 'file-1',
        filename: 'Quote (final).pdf',
        ext: 'pdf',
        inline: true,
        contentUrl: `${testApp.application.publicBasePath}/api/pendingMail/${pending!.id}/attachments/file-1`,
      }),
    ]);
    const file = await w.admin.fetch(
      `/pendingMail/${pending!.id}/attachments/file-1`,
    );
    expect(file.status).toBe(200);
    expect(await file.text()).toBe('mail attachment');
    // Served as a ticket's files are: a download, never rendered as a page.
    expect(file.headers.get('content-type')).toBe('application/pdf');
    expect(file.headers.get('x-content-type-options')).toBe('nosniff');
    expect(file.headers.get('content-security-policy')).toContain('sandbox');
    expect(file.headers.get('content-disposition')).toBe(
      "attachment; filename*=UTF-8''Quote%20%28final%29.pdf",
    );
    expect(w.mock.getAttachment).toHaveBeenLastCalledWith(
      { actorId: w.serviceUser.id },
      w.accountId,
      String(pending!.messageId),
      'file-1',
    );
    // Only what the message carries.
    const other = await w.admin.fetch(
      `/pendingMail/${pending!.id}/attachments/other`,
    );
    expect(other.status).toBe(404);
  };

  expect(pending!.snapshot).toBeTypeOf('object');
  await checkAttachments();
  // Some drivers return the same JSON column as a string.
  const messages = w.database.connection().repository('supportMailMessages');
  const filter = { id: pending!.id };
  await messages.updateOne({
    filter,
    values: { snapshot: JSON.stringify(pending!.snapshot) },
  });
  expect((await messages.findOne({ filter }))?.snapshot).toBeTypeOf('string');
  await checkAttachments();
});

test('a claim answers once the ticket is made, its acknowledgement going out after', async ({
  testApp,
}) => {
  const w = await world(testApp, { ack: true });
  const sender = `later-${w.num}@example.test`;
  w.message({ from: { address: sender } });
  await w.poll();
  const [pending] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  // The provider takes its time to accept the acknowledgement.
  let accept!: () => void;
  const accepted = new Promise<void>((resolve) => {
    accept = resolve;
  });
  const original = vi.mocked(w.mock.sendMessage).getMockImplementation()!;
  vi.mocked(w.mock.sendMessage).mockImplementation(async (ctx, input) => {
    await accepted;
    return original(ctx, input);
  });
  const claimed = await send(
    w.admin,
    'POST',
    `/pendingMail/${pending!.id}/claim`,
    { companyId: w.company.id, name: 'Later' },
    key(),
  );
  expect(claimed.status).toBe(200);
  const [processed] = await w.rows('supportMailMessages', {
    id: String(pending!.id),
  });
  expect(processed!.ticketId).toBeTruthy();
  // Answered while the acknowledgement still waits on the provider.
  expect(w.sent).toHaveLength(0);
  accept();
  await vi.waitFor(() => expect(w.sent).toHaveLength(1));
});

test('claiming for an existing contact adds what it lacks and never replaces its address', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const contact = async (values: Record<string, unknown>) =>
    (
      await send(w.admin, 'POST', '/contacts', {
        companyId: w.company.id,
        ownerId: w.admin.user.id,
        ...values,
      })
    ).body.data;
  const withOther = await contact({
    name: 'Has another address',
    email: 'other@example.test',
  });
  const without = await contact({ name: 'No address', jobTitle: 'Buyer' });
  const sender = `new-${w.num}@example.test`;
  w.message({ from: { address: sender } });
  await w.poll();
  const [pending] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const claim = (body: Record<string, unknown>) =>
    send(w.admin, 'POST', `/pendingMail/${pending!.id}/claim`, body, key());
  // Another address is how they are reached and sign in: refused, nothing changed.
  const refused = await claim({ contactId: withOther.id });
  expect(refused.status).toBe(400);
  expect(JSON.stringify(refused.body)).toContain('MAIL_CONTACT_EMAIL_DIFFERS');
  expect(
    (await w.rows('contacts', { id: String(withOther.id) }))[0]!.email,
  ).toBe('other@example.test');
  // No address yet: it takes the sender's, and a phone it lacks; its job title stays.
  const claimed = await claim({
    contactId: without.id,
    phone: '+1 555 0100',
    jobTitle: 'Ignored',
  });
  expect(claimed.status).toBe(200);
  expect(
    (await w.rows('contacts', { id: String(without.id) }))[0],
  ).toMatchObject({
    email: sender,
    phone: '+1 555 0100',
    phoneDigits: '15550100',
    jobTitle: 'Buyer',
  });
  expect(
    (await w.rows('supportMailMessages', { id: String(pending!.id) }))[0]!
      .state,
  ).toBe('processed');
});

test('a mailbox ignores the senders on its list, by address or domain, but never a contact', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const domain = `news-${w.num}.test`;
  // Written as people type them; kept lower case, once each. A bare word is not a sender.
  expect(
    (
      await send(w.admin, 'PUT', `/supportMailboxes/${w.mailbox.id}`, {
        ...w.config,
        ignoredSenders: ['nope'],
      })
    ).status,
  ).toBe(400);
  const saved = await send(
    w.admin,
    'PUT',
    `/supportMailboxes/${w.mailbox.id}`,
    {
      ...w.config,
      ignoredSenders: [
        `Alerts@Vendor-${w.num}.test`,
        `@${domain.toUpperCase()}`,
        `alerts@vendor-${w.num}.test`,
      ],
    },
  );
  expect(saved.status).toBe(200);
  expect(saved.body.data.ignoredSenders).toEqual([
    `alerts@vendor-${w.num}.test`,
    `@${domain}`,
  ]);
  const colleague = (
    await send(w.admin, 'POST', '/contacts', {
      companyId: w.company.id,
      name: 'Reader',
      email: `reader@${domain}`,
      ownerId: w.admin.user.id,
    })
  ).body.data;
  const byAddress = w.message({
    from: { address: `alerts@vendor-${w.num}.test` },
  });
  const byDomain = w.message({ from: { address: `digest@${domain}` } });
  const subdomain = w.message({ from: { address: `digest@mail.${domain}` } });
  const contact = w.message({ from: { address: colleague.email } });
  await w.poll();
  const rows = await w.rows('supportMailMessages', { mailboxId: w.mailbox.id });
  const row = (m: typeof byAddress) =>
    rows.find((r) => r.messageId === m.message.id)!;
  expect(row(byAddress)).toMatchObject({
    state: 'ignored',
    reason: 'MAIL_SENDER_IGNORED',
  });
  expect(row(byDomain)).toMatchObject({
    state: 'ignored',
    reason: 'MAIL_SENDER_IGNORED',
  });
  expect(row(subdomain)).toMatchObject({
    state: 'pending',
    reason: 'MAIL_SENDER_UNKNOWN',
  });
  expect(row(contact).state).toBe('processed');
  // Listed apart from what the automatic filter and people ignored.
  const ignoredIds = async (reason: string) =>
    (
      await send(
        w.admin,
        'GET',
        `/pendingMail?view=ignored&mailboxId=${w.mailbox.id}&reason=${reason}`,
      )
    ).body.data.map((m: { id: string }) => m.id);
  expect(await ignoredIds('MAIL_SENDER_IGNORED')).toEqual(
    expect.arrayContaining([row(byAddress).id, row(byDomain).id]),
  );
  expect(await ignoredIds('manual')).toEqual([]);
  // Processed again by a person, the list is left out: from an unknown sender, it waits.
  expect(
    (
      await send(
        w.admin,
        'POST',
        `/pendingMail/${row(byDomain).id}/restore`,
        {},
        key(),
      )
    ).status,
  ).toBe(200);
  expect(
    (await w.rows('supportMailMessages', { id: String(row(byDomain).id) }))[0],
  ).toMatchObject({ state: 'pending', reason: 'MAIL_SENDER_UNKNOWN' });
});

test("ignoring a mail can add its sender to the list, setting aside that sender's other waiting mail", async ({
  testApp,
}) => {
  const w = await world(testApp);
  const domain = `promo-${w.num}.test`;
  const first = w.message({ from: { address: `deals@${domain}` } });
  const second = w.message({ from: { address: `offers@${domain}` } });
  const elsewhere = w.message({
    from: { address: `someone-${w.num}@elsewhere.test` },
  });
  await w.poll();
  const rows = await w.rows('supportMailMessages', { mailboxId: w.mailbox.id });
  const row = (m: typeof first) =>
    rows.find((r) => r.messageId === m.message.id)!;
  const ignored = await send(
    w.admin,
    'POST',
    `/pendingMail/${row(first).id}/ignore`,
    { ignoreSender: 'domain' },
    key(),
  );
  expect(ignored.status).toBe(200);
  expect(ignored.body.data.sender).toEqual({ rule: `@${domain}`, ignored: 1 });
  const [mailbox] = await w.rows('supportMailboxes', { id: w.mailbox.id });
  expect(mailbox!.ignoredSenders).toEqual([`@${domain}`]);
  const state = async (m: typeof first) =>
    (await w.rows('supportMailMessages', { id: String(row(m).id) }))[0];
  // The mail ignored keeps why it waited; the other is set aside by the list.
  expect(await state(first)).toMatchObject({
    state: 'ignored',
    reason: 'MAIL_SENDER_UNKNOWN',
  });
  expect(await state(second)).toMatchObject({
    state: 'ignored',
    reason: 'MAIL_SENDER_IGNORED',
  });
  expect((await state(elsewhere))!.state).toBe('pending');
  // Mail from that domain arriving later goes straight to ignored mail.
  const later = w.message({ from: { address: `news@${domain}` } });
  await w.poll();
  const [laterRow] = await w.rows('supportMailMessages', {
    messageId: later.message.id,
  });
  expect(laterRow).toMatchObject({
    state: 'ignored',
    reason: 'MAIL_SENDER_IGNORED',
  });
  // A contact's address is never added: the mail is ignored, the list stays as it was.
  const contactMail = w.message({ subject: '[#999999] where is it' });
  await w.poll();
  const [contactRow] = await w.rows('supportMailMessages', {
    messageId: contactMail.message.id,
  });
  expect(contactRow!.state).toBe('pending');
  const contactIgnored = await send(
    w.admin,
    'POST',
    `/pendingMail/${contactRow!.id}/ignore`,
    { ignoreSender: 'address' },
    key(),
  );
  expect(contactIgnored.body.data.sender ?? null).toBeNull();
  expect(
    (await w.rows('supportMailboxes', { id: w.mailbox.id }))[0]!.ignoredSenders,
  ).toEqual([`@${domain}`]);
});

test('ignored mail is listed apart, can be read, and comes back when processed again', async ({
  testApp,
}) => {
  const w = await world(testApp);
  // One a person ignores, one the automatic filter sets aside although the sender is a contact.
  const unknown = w.message({
    from: { address: `later-${w.num}@example.test` },
  });
  const automatic = w.message({ subject: 'Automatic reply: away' });
  await w.poll();
  const rows = await w.rows('supportMailMessages', { mailboxId: w.mailbox.id });
  const person = rows.find((r) => r.messageId === unknown.message.id)!;
  const filtered = rows.find((r) => r.messageId === automatic.message.id)!;
  expect(filtered).toMatchObject({ state: 'ignored', reason: 'MAIL_FILTERED' });
  expect(filtered.ignoredAt).toBeTruthy();
  expect(
    (await send(w.admin, 'POST', `/pendingMail/${person.id}/ignore`, {}, key()))
      .status,
  ).toBe(200);
  expect(
    (await w.rows('supportMailMessages', { id: String(person.id) }))[0]!
      .ignoredAt,
  ).toBeTruthy();
  const list = (view?: string) =>
    send(w.admin, 'GET', `/pendingMail${view ? `?view=${view}` : ''}`);
  // The ignored list says who set each aside: the person by name, the filter by nobody.
  const ignoredBy = Object.fromEntries(
    (await list('ignored')).body.data.map(
      (m: { id: string; ignoredBy: { id: string } | null }) => [
        m.id,
        m.ignoredBy?.id ?? null,
      ],
    ),
  );
  expect(ignoredBy[String(person.id)]).toBe(w.admin.user.id);
  expect(ignoredBy[String(filtered.id)]).toBeNull();
  // Its own page says so too: when, and the person, or nobody for the filter.
  const detail = (id: unknown) =>
    send(w.admin, 'GET', `/pendingMail/${String(id)}`);
  const byPerson = (await detail(person.id)).body.data;
  expect(byPerson.ignoredAt).toBeTruthy();
  expect(byPerson.ignoredBy?.id).toBe(w.admin.user.id);
  const byFilter = (await detail(filtered.id)).body.data;
  expect(byFilter.ignoredAt).toBeTruthy();
  expect(byFilter.ignoredBy).toBeNull();
  expect(
    (await list()).body.data.map((m: { id: string }) => m.id),
  ).not.toContain(person.id);
  expect(
    (await list('ignored')).body.data.map(
      (m: { id: string; reason: string }) => [m.id, m.reason],
    ),
  ).toEqual(
    expect.arrayContaining([
      // Ignoring keeps why it waited.
      [person.id, 'MAIL_SENDER_UNKNOWN'],
      [filtered.id, 'MAIL_FILTERED'],
    ]),
  );
  // Filtered: by the mailbox, and by who set it aside.
  const ids = async (query: string) =>
    (await send(w.admin, 'GET', `/pendingMail?${query}&pageSize=100`)).body.data
      .filter((m: { mailboxId: string }) => m.mailboxId === w.mailbox.id)
      .map((m: { id: string }) => m.id);
  expect(
    await ids(`view=ignored&mailboxId=${w.mailbox.id}&reason=manual`),
  ).toEqual([person.id]);
  expect(
    await ids(`view=ignored&mailboxId=${w.mailbox.id}&reason=MAIL_FILTERED`),
  ).toEqual([filtered.id]);
  const other = (
    await send(
      w.admin,
      'GET',
      `/pendingMail?view=ignored&mailboxId=${randomUUID()}`,
    )
  ).body.data;
  expect(other).toEqual([]);
  // The mailboxes to filter by, for whoever reads pending mail.
  expect(
    (await send(w.admin, 'GET', '/pendingMail/mailboxes')).body.data,
  ).toContainEqual({
    id: w.mailbox.id,
    address: w.mailboxAddress,
    displayName: 'Customer Support',
    enabled: true,
  });
  expect(
    (await send(w.admin, 'GET', `/pendingMail/${person.id}`)).body.data.state,
  ).toBe('ignored');
  // Ignored mail cannot be claimed as it is.
  expect(
    (
      await send(
        w.admin,
        'POST',
        `/pendingMail/${person.id}/claim`,
        { contactId: w.contact.id },
        key(),
      )
    ).status,
  ).toBe(404);
  // Processed again: an unknown sender waits for a person once more.
  const restored = await send(
    w.admin,
    'POST',
    `/pendingMail/${person.id}/restore`,
    {},
    key(),
  );
  expect(restored.status).toBe(200);
  expect(
    (await w.rows('supportMailMessages', { id: String(person.id) }))[0],
  ).toMatchObject({
    state: 'pending',
    reason: 'MAIL_SENDER_UNKNOWN',
    ignoredAt: null,
  });
  // The filter is left out for mail a person brings back: the contact's mail becomes a ticket.
  expect(
    (
      await send(
        w.admin,
        'POST',
        `/pendingMail/${filtered.id}/restore`,
        {},
        key(),
      )
    ).status,
  ).toBe(200);
  const [after] = await w.rows('supportMailMessages', {
    id: String(filtered.id),
  });
  expect(after!.state).toBe('processed');
  expect(after!.ticketId).toBeTruthy();
  // Listed as processed, with the ticket it went into.
  const [ticket] = await w.rows('tickets', { id: String(after!.ticketId) });
  const processed = (await list('processed')).body.data.find(
    (m: { id: string }) => m.id === filtered.id,
  );
  expect(processed).toMatchObject({
    state: 'processed',
    ticket: { id: after!.ticketId, number: Number(ticket!.number) },
  });
});

test('a claim cannot give the ticket to someone who is not an active colleague', async ({
  testApp,
}) => {
  const w = await world(testApp);
  w.message({ from: { address: 'stranger@example.test' } });
  await w.poll();
  const [pending] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const refused = await send(
    w.admin,
    'POST',
    `/pendingMail/${pending!.id}/claim`,
    {
      ownerId: randomUUID(),
      companyId: w.company.id,
      name: 'Stranger',
    },
    key(),
  );
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('OWNER_INVALID');
  expect(
    (await w.rows('supportMailMessages', { id: String(pending!.id) }))[0]!
      .state,
  ).toBe('pending');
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
      {
        title: 'Cannot export reports',
        ownerId: w.admin.user.id,
        companyId: w.company.id,
        name: 'Stranger',
      },
      operationKey,
    );
  expect((await claim()).status).toBe(200);
  vi.mocked(w.mock.getMessage).mockClear();
  expect((await claim()).status).toBe(200);
  expect(w.mock.getMessage).not.toHaveBeenCalled();
  expect(
    await w.rows('contacts', { email: 'stranger@example.test' }),
  ).toHaveLength(1);
  const [claimed] = await w.rows('supportMailMessages', {
    id: String(pending!.id),
  });
  // The ticket is called what the person named it, not by the subject.
  const [claimedTicket] = await w.rows('tickets', {
    id: String(claimed!.ticketId),
  });
  expect(claimedTicket!.title).toBe('Cannot export reports');
  // And goes to whom it was given.
  expect(claimedTicket!.ownerId).toBe(w.admin.user.id);
  // Made a ticket by a person: the timeline says they created it.
  expect(
    await w.rows('ticketEntries', {
      ticketId: claimedTicket!.id,
      action: 'created',
    }),
  ).toEqual([
    expect.objectContaining({ actorType: 'person', actorId: w.admin.user.id }),
  ]);
  expect(claimed).toMatchObject({
    state: 'processed',
    outcome: 'created',
    processedById: w.admin.user.id,
  });
  // The processed list names who made it a ticket.
  const listed = (
    await send(w.admin, 'GET', '/pendingMail?view=processed')
  ).body.data.find((m: { id: string }) => m.id === pending!.id);
  expect(listed).toMatchObject({
    outcome: 'created',
    processedBy: { id: w.admin.user.id },
  });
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

test('mail without a subject is titled so, in its language, and replies take the title as edited', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const chinese = w.message({ subject: '', text: '登录不了，请帮忙看看。' });
  const english = w.message({ subject: '', text: 'I cannot sign in.' });
  await w.poll();
  const ticketOf = async (id: string) => {
    const [row] = await w.rows('supportMailMessages', { messageId: id });
    return (await w.rows('tickets', { id: String(row!.ticketId) }))[0]!;
  };
  expect((await ticketOf(chinese.message.id)).title).toBe('（无主题）');
  // Nothing but reply prefixes is no subject either; a subject behind them is the title.
  const prefixed = w.message({ subject: '回复：Re: 报工卡住' });
  const bare = w.message({ subject: 'Re: ', text: 'I cannot sign in.' });
  await w.poll();
  expect((await ticketOf(prefixed.message.id)).title).toBe('报工卡住');
  expect((await ticketOf(bare.message.id)).title).toBe('(No subject)');
  const ticket = await ticketOf(english.message.id);
  expect(ticket.title).toBe('(No subject)');
  // Someone names it; the reply goes out under that name.
  await testApp.application.container
    .resolve(databaseManagerToken)
    .connection()
    .query.updateTable('tickets')
    .set({ title: 'Sign-in fails' })
    .where('id', '=', String(ticket.id))
    .execute();
  w.sent.length = 0;
  expect(
    (
      await send(w.admin, 'POST', `/tickets/${String(ticket.id)}/entries`, {
        type: 'reply',
        content: 'We are on it.',
      })
    ).status,
  ).toBe(201);
  // Sent after the answer, so looked for until it is.
  await vi.waitFor(() =>
    expect(w.sent.at(-1)?.subject).toBe(
      `[#${Number(ticket.number)}] Sign-in fails`,
    ),
  );
});

// Drive the provider wait only after the real poll reaches startSync. Advancing
// Date with the timers keeps the production deadline and its one-second checks.
async function pollDuringSync(
  w: Awaited<ReturnType<typeof world>>,
  checks: number,
) {
  const started = Promise.withResolvers<void>();
  vi.mocked(w.mock.startSync).mockImplementationOnce(async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    started.resolve();
    return { id: 'sync-under-way', status: 'running' } as never;
  });
  try {
    const poll = w.poll();
    await Promise.race([started.promise, poll]);
    await vi.advanceTimersByTimeAsync(checks * 1000);
    await poll;
    expect(w.mock.getSyncRun).toHaveBeenCalledTimes(checks);
  } finally {
    vi.useRealTimers();
  }
}

test('mail the provider synchronization brings is taken in by the check that started it', async ({
  testApp,
}) => {
  const w = await world(testApp);
  // The synchronization is under way when the check starts it, and brings the mail before it is over.
  let brought: { message: { id: string } } | undefined;
  vi.mocked(w.mock.getSyncRun).mockImplementationOnce(async () => {
    brought = w.message();
    return { id: 'sync-under-way', status: 'completed' } as never;
  });
  await pollDuringSync(w, 1);
  expect(brought).toBeDefined();
  const [row] = await w.rows('supportMailMessages', {
    messageId: brought!.message.id,
  });
  expect(row?.state).toBe('processed');
});

test('a long synchronization is not waited out: mail it has stored is taken in by the check', async ({
  testApp,
}) => {
  const w = await world(testApp);
  // A run that goes on, as IMAP copy verification does for tens of seconds, with a mail it stored already.
  vi.mocked(w.mock.getSyncRun).mockImplementation(
    async () => ({ id: 'sync-under-way', status: 'running' }) as never,
  );
  const stored = w.message();
  const started = Date.now();
  await pollDuringSync(w, 5);
  // Within the brief wait, not the run's length.
  expect(Date.now() - started).toBeLessThan(9_000);
  const [row] = await w.rows('supportMailMessages', {
    messageId: stored.message.id,
  });
  expect(row?.state).toBe('processed');
}, 20_000);

test('a reply answers before the provider has taken its mail, which goes out after', async ({
  testApp,
}) => {
  const w = await world(testApp);
  w.message();
  await w.poll();
  const [row] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const ticketId = String(row!.ticketId);
  // A provider that takes its time, as Gmail can take many seconds.
  let accept!: () => void;
  const accepted = new Promise<void>((resolve) => {
    accept = resolve;
  });
  const send = vi.mocked(w.mock.sendMessage);
  const quick = send.getMockImplementation()!;
  send.mockImplementationOnce(async (...args) => {
    await accepted;
    return quick(...args);
  });
  const answered = await sendRequest(
    w.admin,
    'POST',
    `/tickets/${ticketId}/entries`,
    {
      type: 'reply',
      content: 'We are on it.',
    },
  );
  expect(answered.status).toBe(201);
  const pending = await w.rows('supportMailDeliveries', { ticketId });
  expect(pending.some((d) => !d.submissionId)).toBe(true);
  accept();
  await vi.waitFor(async () => {
    const deliveries = await w.rows('supportMailDeliveries', { ticketId });
    expect(deliveries.every((d) => d.submissionId)).toBe(true);
  });
});

test('HTML-only mail keeps its complete visible body as plain text', async ({
  testApp,
}) => {
  const w = await world(testApp, { ack: true });
  const saved = await send(
    w.admin,
    'PUT',
    `/supportMailboxes/${w.mailbox.id}`,
    { ...w.config, acks: { 'en-US': '您的编号 #{{number}}' } },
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
  // The acknowledgement quotes the mail it answers, as the ticket holds its text.
  expect(w.sent[0]!.text).toMatch(
    new RegExp(
      `^您的编号 #${ticket!.number}\\n\\n.+\\n> Hello & welcome\\n>\\n> Full content beyond preview\\.$`,
      'u',
    ),
  );
});

test('an acknowledgement goes as kept in the language the customer reads, and in English when that is not known or none of the twelve', async ({
  testApp,
}) => {
  const w = await world(testApp, { ack: true });
  const saved = await send(
    w.admin,
    'PUT',
    `/supportMailboxes/${w.mailbox.id}`,
    {
      ...w.config,
      acks: {
        'zh-CN': '您的编号 #{{number}}',
        'en-US': 'Your ticket #{{number}}',
      },
    },
  );
  expect(saved.status).toBe(200);
  // Every language comes back: those changed as written, the others as shipped.
  expect(Object.keys(saved.body.data.acks)).toHaveLength(12);
  expect(saved.body.data.acks['en-US']).toBe('Your ticket #{{number}}');
  expect(saved.body.data.acks['ja-JP']).toContain('#{{number}}');
  expect(saved.body.data).not.toHaveProperty('ack');

  const asked: string[] = [];
  let language: string | null = 'en-GB';
  w.service.languageAcknowledgementsWith((ticketId) => {
    asked.push(ticketId);
    return Promise.resolve(language);
  });
  const first = w.message({ text: 'Hello, the export fails.' });
  await w.poll();
  const [link] = await w.rows('supportMailMessages', {
    messageId: first.message.id,
  });
  const [ticket] = await w.rows('tickets', { id: String(link!.ticketId) });
  expect(asked).toEqual([String(ticket!.id)]);
  // British English reads the English one, as written: nothing is translated.
  expect(w.sent[0]!.text).toMatch(
    new RegExp(`^Your ticket #${ticket!.number}\\n`, 'u'),
  );

  // A language kept as shipped goes as shipped; Traditional Chinese by its script.
  language = 'ja';
  w.message({ text: 'エクスポートできません。', subject: 'Japanese' });
  await w.poll();
  expect(w.sent.at(-1)!.text).toMatch(
    /^お世話になっております。\n\nお問い合わせ.+チケット #\d+ を作成しました。/u,
  );
  language = 'zh-Hant';
  w.message({ text: '無法匯出。', subject: 'Traditional' });
  await w.poll();
  expect(w.sent.at(-1)!.text).toMatch(/建立了工單 #\d+。/u);

  // Chinese reads the Chinese one.
  language = 'zh';
  w.message({ text: '导出失败。', subject: 'Chinese' });
  await w.poll();
  expect(w.sent.at(-1)!.text).toMatch(/^您的编号 #\d+\n/u);

  // None of the twelve, none found, or a failure: the English one.
  for (const [next, subject] of [
    ['sw', 'Swahili'],
    [null, 'Unknown'],
  ] as const) {
    language = next;
    w.message({ text: 'Another question.', subject });
    await w.poll();
    expect(w.sent.at(-1)!.text).toMatch(/^Your ticket #\d+\n/u);
  }
  w.service.languageAcknowledgementsWith(() =>
    Promise.reject(new Error('down')),
  );
  w.message({ text: 'Once more.', subject: 'Failing' });
  await w.poll();
  expect(w.sent.at(-1)!.text).toMatch(/^Your ticket #\d+\n/u);
  // What was kept is only what was changed, so a later release's texts reach the others.
  const [row] = await w.rows('supportMailboxes', { id: w.mailbox.id });
  expect(
    Object.keys(
      typeof row!.acks === 'string'
        ? (JSON.parse(row!.acks) as object)
        : (row!.acks as object),
    ).sort(),
  ).toEqual(['en-US', 'zh-CN']);
});

test('a reply joins its ticket with what it newly says, the earlier mail it quotes hidden; a forwarded mail opening one keeps it all', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const quoted = [
    '希望尽快回复，很急',
    '------------------ Original ------------------',
    'From:  "Support"<help@example.test>;',
    'Subject:  [#1] Help with login',
    '',
    '我们已收到您的邮件。',
  ].join('\n');
  // Opening a ticket, a mail keeps everything: what it forwards is the question.
  const first = w.message({ text: quoted });
  await w.poll();
  const [opened] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const ticketId = String(opened!.ticketId);
  expect(Boolean(opened!.quoteHidden)).toBe(false);
  const [description] = await w.rows('ticketEntries', {
    id: String(opened!.entryId),
  });
  expect(description!.content).toContain('我们已收到您的邮件。');
  // A reply keeps what it newly says.
  w.message({
    inReplyTo: first.message.internetMessageId,
    references: [first.message.internetMessageId!],
    subject: 'Re: Help with login',
    text: 'Still broken.\n\nOn Wed, 11 Nov 2026 at 15:19, Support <help@example.test> wrote:\n> Try again now.',
  });
  await w.poll();
  const reply = (
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id })
  ).find((r) => r.id !== opened!.id)!;
  expect(reply.ticketId).toBe(ticketId);
  expect(Boolean(reply.quoteHidden)).toBe(true);
  const [entry] = await w.rows('ticketEntries', { id: String(reply.entryId) });
  expect(entry!.content).toBe('Still broken.');
  // The ticket says so and where the whole mail is, which still holds the quote.
  const mail = (await send(w.admin, 'GET', `/tickets/${ticketId}/mail`)).body
    .data;
  expect(mail.quoteHidden).toEqual([
    {
      entryId: reply.entryId,
      url: expect.stringContaining(
        `/api/tickets/${ticketId}/mail/bodies/${String(reply.entryId)}`,
      ),
    },
  ]);
  const whole = await w.admin.fetch(
    `/tickets/${ticketId}/mail/bodies/${String(reply.entryId)}`,
  );
  expect(await whole.text()).toContain('> Try again now.');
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
      email: `other-${w.num}@example.test`,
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

test('a subject number naming no ticket gives way to the thread headers, and without them the mail waits', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const first = w.message();
  await w.poll();
  const ticketId = String(
    (await w.rows('supportMailMessages', { mailboxId: w.mailbox.id }))[0]!
      .ticketId,
  );
  const replied = w.message({
    inReplyTo: first.message.internetMessageId,
    references: [first.message.internetMessageId!],
    subject: '[#999999] more files',
  });
  const headless = w.message({ subject: '[#999999] more files' });
  await w.poll();
  const rows = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const row = (m: typeof replied) =>
    rows.find((r) => r.messageId === m.message.id)!;
  expect(row(replied)).toMatchObject({ state: 'processed', ticketId });
  expect(row(headless)).toMatchObject({
    state: 'pending',
    reason: 'MAIL_THREAD_NOT_FOUND',
  });
});

test('mail whose subject and thread name different tickets waits with both, and joins the one a person chooses', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const first = w.message({ subject: 'Login fails' });
  w.message({ subject: 'Exports are garbled' });
  w.message({ subject: 'Something else' });
  await w.poll();
  const mails = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const ticketOf = async (subject: string) => {
    const mail = mails.find(
      (m) =>
        (m.snapshot as { message: { subject: string } }).message.subject ===
        subject,
    )!;
    return (await w.rows('tickets', { id: mail.ticketId }))[0]!;
  };
  const login = await ticketOf('Login fails');
  const exports = await ticketOf('Exports are garbled');
  const other = await ticketOf('Something else');
  // A reply to the login mail, its subject changed to the exports ticket's number.
  const both = w.message({
    inReplyTo: first.message.internetMessageId,
    references: [first.message.internetMessageId!],
    subject: `Re: [#${String(exports.number)}] Exports are garbled`,
    text: 'Both of these, in one mail.',
  });
  await w.poll();
  const row = (
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id })
  ).find((r) => r.messageId === both.message.id)!;
  expect(row).toMatchObject({
    state: 'pending',
    reason: 'MAIL_THREAD_CONFLICT',
  });
  // Its detail names both, for a person to choose.
  const detail = (await send(w.admin, 'GET', `/pendingMail/${row.id}`)).body
    .data;
  expect((detail.tickets as { id: string }[]).map((t) => t.id).sort()).toEqual(
    [String(login.id), String(exports.id)].sort(),
  );
  // Each with how it is named: the replied-to mail is the login ticket's, the subject's number the exports one's.
  expect(detail.tickets).toContainEqual({
    id: String(exports.id),
    number: exports.number,
    title: exports.title,
    via: ['subject'],
  });
  expect(detail.tickets).toContainEqual(
    expect.objectContaining({ id: String(login.id), via: ['reply'] }),
  );
  // A ticket its thread does not name is refused.
  const contactId = String(login.contactId);
  expect(
    (
      await send(w.admin, 'POST', `/pendingMail/${row.id}/claim`, {
        contactId,
        thread: 'join',
        ticketId: String(other.id),
      })
    ).body.error?.reason,
  ).toBe('MAIL_THREAD_CONFLICT');
  // One it names takes it.
  expect(
    (
      await send(w.admin, 'POST', `/pendingMail/${row.id}/claim`, {
        contactId,
        thread: 'join',
        ticketId: String(exports.id),
      })
    ).status,
  ).toBe(200);
  expect(
    (await w.rows('supportMailMessages', { id: row.id }))[0],
  ).toMatchObject({ state: 'processed', ticketId: exports.id });
  expect(
    (
      await w.rows('ticketEntries', {
        ticketId: exports.id,
        type: 'customerMessage',
      })
    ).map((e) => e.content),
  ).toContain('Both of these, in one mail.');
});

test('a reply from someone not on its ticket can join that ticket, making them a contact by mail, or open its own', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const first = w.message();
  await w.poll();
  const ticketId = String(
    (await w.rows('supportMailMessages', { mailboxId: w.mailbox.id }))[0]!
      .ticketId,
  );
  const colleague = (
    await send(w.admin, 'POST', '/contacts', {
      companyId: w.company.id,
      name: 'Colleague',
      email: `colleague-${w.num}@example.test`,
      ownerId: w.admin.user.id,
    })
  ).body.data;
  const reply = (text: string) =>
    w.message({
      from: { address: colleague.email },
      inReplyTo: first.message.internetMessageId,
      references: [first.message.internetMessageId!],
      subject: 'Re: login',
      text,
    });
  const joining = reply('The remaining codes are checked.');
  const apart = reply('A separate question about exports.');
  await w.poll();
  const rows = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const waiting = (m: typeof joining) =>
    rows.find((r) => r.messageId === m.message.id)!;
  // Waiting mail filtered by why it waits.
  const waitingIds = async (query: string) =>
    (
      await send(
        w.admin,
        'GET',
        `/pendingMail?mailboxId=${w.mailbox.id}&pageSize=100&${query}`,
      )
    ).body.data.map((m: { id: string }) => m.id);
  expect((await waitingIds('reason=MAIL_THREAD_FORBIDDEN')).sort()).toEqual(
    [waiting(joining).id, waiting(apart).id].sort(),
  );
  expect(await waitingIds('reason=MAIL_SENDER_UNKNOWN')).toEqual([]);
  // Found by words of the subject or the sender, in any case.
  expect((await waitingIds('q=RE%3A%20LOGIN')).sort()).toEqual(
    [waiting(joining).id, waiting(apart).id].sort(),
  );
  expect(
    (await waitingIds(`q=${encodeURIComponent(colleague.email)}`)).sort(),
  ).toEqual([waiting(joining).id, waiting(apart).id].sort());
  expect(await waitingIds('q=nothing-like-this')).toEqual([]);
  // The ticket list narrows to the mailbox its mail goes through, which the filter offers to anyone viewing tickets.
  const throughMailbox = async (mailboxId: string) =>
    (
      await send(w.admin, 'GET', `/tickets?mailboxId=${mailboxId}`)
    ).body.data.map((row: { id: string }) => row.id);
  expect(await throughMailbox(w.mailbox.id)).toContain(ticketId);
  // Its row names the mailbox it came to, for its mark to say on hover.
  expect(
    (
      (await send(w.admin, 'GET', `/tickets?mailboxId=${w.mailbox.id}`)).body
        .data as { id: string; channelPlace: string | null }[]
    ).find((row) => row.id === ticketId)?.channelPlace,
  ).toBe(w.mailbox.address);
  expect(await throughMailbox(randomUUID())).toEqual([]);
  expect(
    (await send(w.admin, 'GET', '/ticketOptions/mailboxes')).body.data,
  ).toContainEqual(expect.objectContaining({ id: w.mailbox.id }));
  // It names the ticket it replies to and waits.
  expect(waiting(joining)).toMatchObject({
    state: 'pending',
    reason: 'MAIL_THREAD_FORBIDDEN',
    ticketId,
  });
  const ticket = (await w.rows('tickets', { id: ticketId }))[0]!;
  const detail = (
    await send(w.admin, 'GET', `/pendingMail/${waiting(joining).id}`)
  ).body.data;
  expect(detail.ticket).toEqual({
    id: ticketId,
    number: ticket.number,
    title: ticket.title,
  });
  // The sender is a contact already: the claim form starts on them and their company.
  expect(detail.senderContact).toMatchObject({
    id: colleague.id,
    name: 'Colleague',
    company: { id: w.company.id },
  });
  // As it stands, claiming it is refused, as processing refused it.
  expect(
    (
      await send(w.admin, 'POST', `/pendingMail/${waiting(joining).id}/claim`, {
        contactId: colleague.id,
      })
    ).body.error?.reason ?? '',
  ).toBe('MAIL_THREAD_FORBIDDEN');
  expect(
    (
      await send(w.admin, 'POST', `/pendingMail/${waiting(joining).id}/claim`, {
        contactId: colleague.id,
        thread: 'join',
      })
    ).status,
  ).toBe(200);
  expect(
    (await w.rows('supportMailMessages', { id: waiting(joining).id }))[0],
  ).toMatchObject({ state: 'processed', outcome: 'added', ticketId });
  // Processed, it can still be read, with how it went in.
  expect(
    (await send(w.admin, 'GET', `/pendingMail/${waiting(joining).id}`)).body
      .data,
  ).toMatchObject({
    state: 'processed',
    outcome: 'added',
    processedBy: { id: w.admin.user.id },
    ticket: { id: ticketId },
  });
  expect(
    await w.rows('supportMailFollowers', {
      ticketId,
      contactId: colleague.id,
    }),
  ).toHaveLength(1);
  expect(
    (await w.rows('ticketEntries', { ticketId, type: 'customerMessage' })).map(
      (e) => e.content,
    ),
  ).toContain('The remaining codes are checked.');
  // Now one of the ticket's contacts by mail, their next reply goes in on its own.
  reply('One more thing.');
  await w.poll();
  expect(
    (await w.rows('ticketEntries', { ticketId, type: 'customerMessage' })).map(
      (e) => e.content,
    ),
  ).toContain('One more thing.');

  // The other becomes a ticket of its own, whatever it replies to.
  expect(
    (
      await send(w.admin, 'POST', `/pendingMail/${waiting(apart).id}/claim`, {
        contactId: colleague.id,
        title: 'Exports',
        thread: 'new',
      })
    ).status,
  ).toBe(200);
  const own = (
    await w.rows('supportMailMessages', { id: waiting(apart).id })
  )[0]!;
  expect(own).toMatchObject({ state: 'processed', outcome: 'created' });
  expect(own.ticketId).not.toBe(ticketId);
  expect(
    (await w.rows('tickets', { id: String(own.ticketId) }))[0],
  ).toMatchObject({
    title: 'Exports',
    contactId: colleague.id,
  });
  // Processed mail filtered by how it went in: the first on its own, the two claimed by hand.
  const processedIds = async (handled: string) =>
    (
      await send(
        w.admin,
        'GET',
        `/pendingMail?view=processed&mailboxId=${w.mailbox.id}&handled=${handled}&pageSize=100`,
      )
    ).body.data.map((m: { id: string }) => m.id);
  expect((await processedIds('manual')).sort()).toEqual(
    [waiting(joining).id, waiting(apart).id].sort(),
  );
  expect(await processedIds('auto')).not.toContain(waiting(joining).id);
});

test('waiting mail deleted in the mailbox or moved to its trash leaves pending mail, and comes back with the mail', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const stranger = (n: number) => ({
    from: { address: `stranger-${n}-${w.num}@example.test` },
  });
  const deleted = w.message(stranger(1));
  const trashed = w.message(stranger(2));
  const kept = w.message(stranger(3));
  // Set aside by the automatic filter, then deleted in the mailbox too.
  const automatic = w.message({ subject: 'Automatic reply: away' });
  await w.poll();
  const automaticRow = async () =>
    (
      await w.rows('supportMailMessages', { messageId: automatic.message.id })
    )[0];
  expect(await automaticRow()).toMatchObject({
    state: 'ignored',
    reason: 'MAIL_FILTERED',
  });
  automatic.message = { ...automatic.message, folderIds: ['trash'] };
  await w.poll();
  expect(await automaticRow()).toBeUndefined();
  // Back in the inbox, it is filtered again.
  automatic.message = { ...automatic.message, folderIds: ['inbox'] };
  await w.poll();
  expect(await automaticRow()).toMatchObject({
    state: 'ignored',
    reason: 'MAIL_FILTERED',
  });
  // The rest of this test is about waiting mail.
  w.incoming.splice(
    w.incoming.findIndex((m) => m.message.id === automatic.message.id),
    1,
  );
  await w.poll();
  const waiting = async () =>
    (await w.rows('supportMailMessages', { mailboxId: w.mailbox.id }))
      .map((r) => String(r.messageId))
      .sort();
  expect(await waiting()).toEqual(
    [deleted, trashed, kept].map((m) => m.message.id).sort(),
  );
  // Deleted outright; moved to the trash, where Mail lists it while still listing its old place in the inbox until its
  // run ends.
  w.incoming.splice(
    w.incoming.findIndex((m) => m.message.id === deleted.message.id),
    1,
  );
  trashed.message = { ...trashed.message, folderIds: ['inbox', 'trash'] };
  await w.poll();
  expect(await waiting()).toEqual([kept.message.id]);
  // Back in the inbox, it is mail as any other: waiting again.
  w.incoming.push(deleted);
  trashed.message = { ...trashed.message, folderIds: ['inbox'] };
  await w.poll();
  expect(await waiting()).toEqual(
    [deleted, trashed, kept].map((m) => m.message.id).sort(),
  );
  // Spam is never taken in, even from a contact.
  w.message({ subject: 'Spam from a contact', folderIds: ['spam'] });
  await w.poll();
  expect(
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id }),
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

test('retrying a sent copy links the reply entry and routes a header-only response to its ticket', async ({
  testApp,
}) => {
  const w = await world(testApp);
  w.message();
  await w.poll();
  const [original] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const ticketId = String(original!.ticketId);
  const reply = await send(w.admin, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: 'Please try again.',
  });
  expect(reply.status).toBe(201);
  const delivery = await vi.waitFor(async () => {
    const [row] = await w.rows('supportMailDeliveries', { ticketId });
    expect(row?.providerMessageId).toBeTruthy();
    return row!;
  });
  expect(delivery.entryId).toBeTruthy();
  const sentId = '<retried-copy@example.test>';
  const copy = w.message({
    from: { address: w.mailboxAddress },
    providerMessageId: String(delivery.providerMessageId),
    internetMessageId: sentId,
  });
  vi.mocked(w.mock.getMessage).mockRejectedValueOnce(
    new Error('Detail unavailable'),
  );
  await w.poll();
  const [failed] = await w.rows('supportMailMessages', {
    messageId: copy.message.id,
  });
  expect(failed).toMatchObject({
    state: 'retry',
    ticketId: null,
    entryId: null,
  });
  await w.service.retryIncoming(String(failed!.id));
  expect(
    await w.rows('supportMailMessages', { messageId: copy.message.id }),
  ).toMatchObject([
    { id: failed!.id, state: 'processed', ticketId, entryId: delivery.entryId },
  ]);
  w.message({ subject: 'It worked', inReplyTo: sentId });
  await w.poll();
  expect(
    await w.rows('ticketEntries', { ticketId, type: 'customerMessage' }),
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
  const sent = w.message({ from: { address: w.mailboxAddress } });
  await w.poll();
  const rows = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  expect(rows.map((r) => r.state)).toEqual(Array(5).fill('ignored'));
  // The mailbox's own sent copy is told apart from automatic mail, and listed nowhere.
  const copy = rows.find((r) => r.messageId === sent.message.id)!;
  expect(copy.reason).toBe('MAIL_SENT');
  expect(
    rows.filter((r) => r.messageId !== sent.message.id).map((r) => r.reason),
  ).toEqual(Array(4).fill('MAIL_FILTERED'));
  // Other tests' mailboxes share the list: only this mailbox's mail is looked at.
  const ignored = (
    await send(w.admin, 'GET', '/pendingMail?view=ignored&pageSize=100')
  ).body.data
    .filter((m: { mailboxId: string }) => m.mailboxId === w.mailbox.id)
    .map((m: { id: string }) => m.id);
  expect(ignored).toHaveLength(4);
  expect(ignored).not.toContain(copy.id);
  w.message({ subject: 'Please help with email delivery' });
  await w.poll();
  expect(
    (await w.rows('supportMailMessages', { mailboxId: w.mailbox.id })).filter(
      (r) => r.state === 'processed',
    ),
  ).toHaveLength(1);
});

test('a long mail goes into its ticket cut short, its whole text read on its own', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const lines = Array.from(
    { length: 3000 },
    (_, i) => `2026-11-09 02:00:00 INFO job=sync run=${i} status=ok`,
  );
  const full = lines.join('\n');
  w.message({ subject: 'Long log', text: full });
  // From someone who is not a contact: it waits in pending mail.
  const stranger = w.message({
    subject: 'Long log from a stranger',
    text: full,
    from: { address: `stranger-${w.num}@example.test` },
  });
  await w.poll();
  const rows = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const processed = rows.find((r) => r.state === 'processed')!;
  expect(processed.fullBodyLength).toBe(full.length);
  const entry = (
    await w.rows('ticketEntries', {
      ticketId: String(processed.ticketId),
      type: 'customerMessage',
    })
  )[0]!;
  const shown = String(entry.content);
  expect(shown.length).toBeLessThanOrEqual(20_000);
  expect(shown.length).toBeGreaterThan(10_000);
  // Cut at a line's end, never inside one.
  expect(lines).toContain(shown.split('  \n').at(-1));
  const ticket = (
    await w.rows('tickets', { id: String(processed.ticketId) })
  )[0]!;
  expect(ticket.description).toBe(shown);
  const mail = (
    await send(w.admin, 'GET', `/tickets/${String(processed.ticketId)}/mail`)
  ).body.data;
  expect(mail.cutBodies).toEqual([
    {
      entryId: entry.id,
      length: processed.fullBodyLength,
      url: expect.stringMatching(
        new RegExp(
          `/api/tickets/${String(processed.ticketId)}/mail/bodies/${String(entry.id)}$`,
        ),
      ),
    },
  ]);
  const whole = await w.admin.fetch(
    `/tickets/${String(processed.ticketId)}/mail/bodies/${String(entry.id)}`,
  );
  expect(whole.status).toBe(200);
  expect(whole.headers.get('content-type')).toBe('text/plain; charset=utf-8');
  expect(whole.headers.get('x-content-type-options')).toBe('nosniff');
  expect(await whole.text()).toBe(full);
  expect(
    (
      await w.admin.fetch(
        `/tickets/${String(processed.ticketId)}/mail/bodies/${randomUUID()}`,
      )
    ).status,
  ).toBe(404);

  const waiting = rows.find((r) => r.messageId === stranger.message.id)!;
  const detail = (await send(w.admin, 'GET', `/pendingMail/${waiting.id}`)).body
    .data;
  expect(detail.snapshot.message.text.length).toBeLessThanOrEqual(20_000);
  // Not a contact: nothing to start from.
  expect(detail.senderContact).toBeNull();
  expect(detail.fullBody).toEqual({
    length: full.length,
    url: expect.stringMatching(
      new RegExp(`/api/pendingMail/${String(waiting.id)}/body$`),
    ),
  });
  const pendingWhole = await w.admin.fetch(`/pendingMail/${waiting.id}/body`);
  expect(await pendingWhole.text()).toBe(full);

  // A short mail is shown whole and says nothing about it.
  const short = w.message({
    subject: 'Short',
    from: { address: `stranger-${w.num}@example.test` },
  });
  await w.poll();
  const shortRow = (
    await w.rows('supportMailMessages', { messageId: short.message.id })
  )[0]!;
  expect(
    (await send(w.admin, 'GET', `/pendingMail/${shortRow.id}`)).body.data
      .fullBody,
  ).toBeNull();
});

test('a check loads bodies Mail left out, one each check, and processes the mail', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const first = w.message({ contentStatus: 'deferred', text: undefined });
  const second = w.message({ contentStatus: 'deferred', text: undefined });
  for (const item of [first, second])
    w.loads.set(item.message.id, {
      contentStatus: 'complete',
      text: `Log ${item.message.id}`,
    });
  await w.poll();
  let rows = await w.rows('supportMailMessages', { mailboxId: w.mailbox.id });
  // One load this check; the other mail is left for the next, not set aside.
  expect(w.mock.retryMessageContent).toHaveBeenCalledTimes(1);
  expect(w.mock.retryMessageContent).toHaveBeenCalledWith(
    { actorId: w.serviceUser.id },
    w.accountId,
    first.message.id,
  );
  expect(rows.map((r) => [r.messageId, r.state])).toEqual([
    [first.message.id, 'processed'],
  ]);
  await w.poll();
  rows = await w.rows('supportMailMessages', { mailboxId: w.mailbox.id });
  expect(rows.every((r) => r.state === 'processed')).toBe(true);
  expect(rows).toHaveLength(2);
  expect(
    (
      await w.rows('ticketEntries', {
        ticketId: String(
          rows.find((r) => r.messageId === second.message.id)!.ticketId,
        ),
        type: 'customerMessage',
      })
    )[0]!.content,
  ).toBe(`Log ${second.message.id}`);
});

test('a body that cannot be loaded waits for a retry, which loads it again', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const deferred = w.message({ contentStatus: 'deferred', text: undefined });
  await w.poll();
  const row = (
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id })
  ).find((r) => r.messageId === deferred.message.id)!;
  expect(row).toMatchObject({
    state: 'retry',
    reason: 'MAIL_CONTENT_INCOMPLETE',
  });
  // Loaded once when first seen; a failed load is not tried again by later checks.
  expect(w.mock.retryMessageContent).toHaveBeenCalledTimes(1);
  await w.poll();
  expect(w.mock.retryMessageContent).toHaveBeenCalledTimes(1);
  // A body that still cannot be loaded leaves the mail waiting, as it was.
  const again = await send(w.admin, 'POST', `/pendingMail/${row.id}/retry`, {});
  expect(again.status).toBe(200);
  // The answer says how it went: still waiting, and why.
  expect(again.body.data).toEqual({
    id: row.id,
    state: 'retry',
    reason: 'MAIL_CONTENT_INCOMPLETE',
    outcome: null,
    ticket: null,
  });
  w.loads.set(deferred.message.id, {
    contentStatus: 'complete',
    text: 'Forty thousand lines of log',
  });
  const loaded = await send(
    w.admin,
    'POST',
    `/pendingMail/${row.id}/retry`,
    {},
  );
  expect(loaded.status).toBe(200);
  expect(loaded.body.data).toMatchObject({
    state: 'processed',
    reason: null,
    outcome: 'created',
    ticket: { number: expect.any(Number) },
  });
  expect(w.mock.retryMessageContent).toHaveBeenLastCalledWith(
    { actorId: w.serviceUser.id },
    w.accountId,
    deferred.message.id,
  );
  const processed = (await w.rows('supportMailMessages', { id: row.id }))[0]!;
  expect(processed.state).toBe('processed');
  expect(
    (
      await w.rows('ticketEntries', {
        ticketId: String(processed.ticketId),
        type: 'customerMessage',
      })
    )[0]!.content,
  ).toBe('Forty thousand lines of log');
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

test('a person can make a ticket of mail whose body cannot be downloaded, the ticket saying so', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const broken = w.message({
    contentStatus: 'failed',
    text: undefined,
    preview: 'Forwarding last night’s alert',
  });
  await w.poll();
  const row = (
    await w.rows('supportMailMessages', { messageId: broken.message.id })
  )[0]!;
  expect(row).toMatchObject({
    state: 'retry',
    reason: 'MAIL_CONTENT_INCOMPLETE',
  });
  const claimed = await send(w.admin, 'POST', `/pendingMail/${row.id}/claim`, {
    contactId: w.contact.id,
    title: 'Overnight alert',
  });
  expect(claimed.status).toBe(200);
  // Claiming tried once more to load it.
  expect(w.mock.retryMessageContent).toHaveBeenCalledTimes(2);
  const processed = (await w.rows('supportMailMessages', { id: row.id }))[0]!;
  // Processed, still saying why its body is missing.
  expect(processed).toMatchObject({
    state: 'processed',
    outcome: 'created',
    reason: 'MAIL_CONTENT_INCOMPLETE',
  });
  const ticketId = String(processed.ticketId);
  const entry = (
    await w.rows('ticketEntries', { ticketId, type: 'customerMessage' })
  )[0]!;
  // What the provider previewed is what it holds.
  expect(entry.content).toBe('Forwarding last night’s alert');
  expect(
    (await send(w.admin, 'GET', `/tickets/${ticketId}/mail`)).body.data
      .missingBodies,
  ).toEqual([entry.id]);
});

test('Cc contacts become followers; public replies send, notes do not; attachment bytes go both ways', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const cc = (
    await send(w.admin, 'POST', '/contacts', {
      companyId: w.company.id,
      name: 'Follower',
      email: `follower-${w.num}@example.test`,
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
  // The attachment claims to be a web page: it is kept as bytes to download, never a page to render.
  w.mock.getAttachment.mockImplementationOnce(async () => ({
    fileName: 'page.html',
    contentType: 'text/html',
    stream: new Blob(['mail attachment']).stream(),
  }));
  await w.poll();
  const [link] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const ticketId = String(link!.ticketId);
  expect(await w.rows('supportMailFollowers', { ticketId })).toHaveLength(1);
  // The message shows whom the mail came from and was copied to, as the mail had them.
  expect(
    (await send(w.admin, 'GET', `/tickets/${ticketId}/mail`)).body.data
      .envelopes,
  ).toEqual([
    {
      entryId: link!.entryId,
      from: { address: w.customerEmail },
      cc: [{ address: cc.email }, { address: cc.email }],
    },
  ]);
  const files = await w.rows('supportFiles', {
    ownerId: String(link!.entryId),
  });
  expect(files).toHaveLength(1);
  expect(files[0]).toMatchObject({
    filename: 'page.html',
    mimeType: 'application/octet-stream',
  });
  const detail = (await send(w.admin, 'GET', `/tickets/${ticketId}`)).body.data;
  const entries = (await send(w.admin, 'GET', `/tickets/${ticketId}/entries`))
    .body.data;
  const attachment = entries.find((e: any) => e.id === link!.entryId).files[0];
  // The message that came by mail says so: its channel, for a timeline whose messages came more than one way.
  expect(entries.find((e: any) => e.id === link!.entryId).channel).toBe(
    'email',
  );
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
        content: 'Please **try again**.',
        fileIds: [uploaded.data.record.id],
      })
    ).status,
  ).toBe(201);
  // Sent after the answer.
  await vi.waitFor(() => expect(w.sent).toHaveLength(1));
  expect(w.sent[0]!.cc).toEqual([{ address: cc.email, name: 'Follower' }]);
  expect(w.sent[0]!.attachmentIds).toHaveLength(1);
  // The formatting as the reply box wrote it, and clean text beside it.
  expect(w.sent[0]!.html).toContain('<strong>try again</strong>');
  expect(w.sent[0]!.text).toBe('Please try again.');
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
  // The tags a new ticket may get, each with its colour, as the form draws them.
  const tag = await send(w.admin, 'POST', '/tags', {
    name: `Mail ${w.num}`,
    color: 'teal',
  });
  expect(tag.status).toBe(201);
  const defaults = await send(w.admin, 'GET', '/supportMailboxes/defaults');
  expect(defaults.status).toBe(200);
  expect(defaults.body.data.tags).toContainEqual({
    id: tag.body.data.id,
    name: `Mail ${w.num}`,
    color: 'teal',
  });
});

test('a mailbox that never received or sent mail can be deleted with its Mail account; one that has is only turned off', async ({
  testApp,
}) => {
  const fresh = await world(testApp);
  const removeAccount = vi.fn(async () => undefined);
  Object.assign(fresh.mock, { removeAccount });
  const path = `/supportMailboxes/${fresh.mailbox.id as string}`;
  // Someone who may not configure mailboxes cannot delete one.
  const username = `mailreader${fresh.num}${randomUUID().slice(0, 6)}`;
  const password = 'Support-test-123!';
  expect(
    (
      await send(fresh.admin, 'POST', '/users', {
        username,
        email: `${username}@example.test`,
        name: username,
        password,
        roleScopes: { app: [] },
      })
    ).status,
  ).toBe(201);
  const outsider = await signIn(testApp, { username, password });
  expect((await send(outsider, 'DELETE', path)).status).toBe(403);

  const deleted = await send(fresh.admin, 'DELETE', path);
  expect(deleted.status).toBe(204);
  expect(
    await fresh.rows('supportMailboxes', { id: fresh.mailbox.id }),
  ).toEqual([]);
  expect(removeAccount).toHaveBeenCalledWith(
    { actorId: fresh.serviceUser.id },
    fresh.config.accountId,
  );
  expect((await send(fresh.admin, 'DELETE', path)).status).toBe(404);

  // Once mail came in, the mailbox holds its tickets' history and stays.
  const used = await world(testApp);
  used.message();
  await used.poll();
  const refused = await send(
    used.admin,
    'DELETE',
    `/supportMailboxes/${used.mailbox.id as string}`,
  );
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('MAILBOX_IN_USE');
  expect(
    await used.rows('supportMailboxes', { id: used.mailbox.id }),
  ).toHaveLength(1);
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

async function queueDeliveries(
  w: Awaited<ReturnType<typeof world>>,
  count: number,
) {
  w.message();
  await w.poll();
  const [original] = await w.rows('supportMailMessages', {
    mailboxId: w.mailbox.id,
  });
  const ticketId = String(original!.ticketId);
  const now = Date.now();
  const rows = Array.from({ length: count }, (_, i) => ({
    id: randomUUID(),
    mailboxId: w.mailbox.id,
    ticketId,
    operationKey: key(),
    text: `Reply ${i}`,
    status: 'unsubmitted',
    createdAt: new Date(now - (count - i) * 1000),
  }));
  // Insertion order must not decide which messages a limited batch takes.
  await w.database
    .connection()
    .query.insertInto('supportMailDeliveries')
    .values([...rows].reverse())
    .execute();
  return { ticketId, rows };
}

test('a full batch of permanent failures leaves room for new mail and can be retried manually', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const { ticketId, rows } = await queueDeliveries(w, 101);
  const contacts = w.database.connection().repository('contacts');
  await contacts.updateOne({
    filter: { id: w.contact.id },
    values: { employed: false },
  });
  await w.poll();
  const failed = await w.rows('supportMailDeliveries', {
    ticketId,
    status: 'failed',
  });
  expect(failed).toHaveLength(100);
  expect(
    failed.every(
      (row) =>
        row.error === 'MAIL_RECIPIENT_UNAVAILABLE' &&
        row.attempts === 1 &&
        row.nextAttemptAt === null,
    ),
  ).toBe(true);
  await contacts.updateOne({
    filter: { id: w.contact.id },
    values: { employed: true },
  });
  await w.poll();
  await w.service.submitTicket(ticketId);
  expect(w.sent.map((mail) => mail.idempotencyKey)).toEqual([
    rows[100]!.operationKey,
  ]);
  const retry = await send(
    w.admin,
    'POST',
    `/tickets/${ticketId}/mail/${rows[0]!.id}/retry`,
    {},
  );
  expect(retry.body.data).toMatchObject({ status: 'accepted', error: null });
  expect(w.sent.map((mail) => mail.idempotencyKey)).toEqual([
    rows[100]!.operationKey,
    rows[0]!.operationKey,
  ]);
});

test('transient send failures back off exponentially and resume in creation order', async ({
  testApp,
}) => {
  const w = await world(testApp);
  const { ticketId, rows } = await queueDeliveries(w, 2);
  const start = Date.now();
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(start);
    w.setFailSend(true);
    await w.poll();
    expect(w.sent.map((mail) => mail.idempotencyKey)).toEqual(
      rows.map((row) => row.operationKey),
    );
    const first = [...w.sent];
    vi.setSystemTime(start + 29_999);
    await w.poll();
    await w.service.submitTicket(ticketId);
    expect(w.sent).toEqual(first);
    vi.setSystemTime(start + 30_000);
    await w.poll();
    expect(w.sent).toEqual([...first, ...first]);
    w.setFailSend(false);
    vi.setSystemTime(start + 89_999);
    await w.poll();
    expect(w.sent).toHaveLength(4);
    vi.setSystemTime(start + 90_000);
    await w.poll();
    expect(w.sent).toEqual([...first, ...first, ...first]);
    expect(await w.rows('supportMailDeliveries', { ticketId })).toMatchObject([
      { status: 'accepted', attempts: 2, nextAttemptAt: null, error: null },
      { status: 'accepted', attempts: 2, nextAttemptAt: null, error: null },
    ]);
  } finally {
    vi.useRealTimers();
  }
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

test('a finished ticket, resolved or closed, reopens on a reply within its period, and past it keeps the mail for a person', async ({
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
  // Closed (as it closes by itself after no reply), a reply within the period reopens it all the same.
  w.message({ inReplyTo: first.message.internetMessageId });
  await w.poll();
  expect((await w.rows('tickets', { id: ticketId }))[0]!.status).toBe('open');
  // Past the period, the reply waits.
  await runtime.fire('tickets', ticketId, 'complete', {
    actor: { id: w.admin.user.id },
    requestId: randomUUID(),
  });
  await w.database
    .connection()
    .repository('tickets')
    .updateOne({
      filter: { id: ticketId },
      values: { completedAt: new Date(Date.now() - 365 * 24 * 3_600_000) },
    });
  w.message({ inReplyTo: first.message.internetMessageId });
  await w.poll();
  expect((await w.rows('tickets', { id: ticketId }))[0]!.status).toBe('done');
  const late = (
    await w.rows('supportMailMessages', { mailboxId: w.mailbox.id })
  ).at(-1)!;
  expect(late).toMatchObject({
    state: 'pending',
    reason: 'MAIL_TICKET_CLOSED',
    ticketId,
  });
  // A person may still add it to that ticket, which reopens it: the period limits only the customer.
  const ticket = (await w.rows('tickets', { id: ticketId }))[0]!;
  expect(
    (
      await send(w.admin, 'POST', `/pendingMail/${String(late.id)}/claim`, {
        contactId: String(ticket.contactId),
        thread: 'join',
      })
    ).status,
  ).toBe(200);
  expect((await w.rows('tickets', { id: ticketId }))[0]!.status).toBe('open');
  expect(
    (await w.rows('supportMailMessages', { id: late.id }))[0],
  ).toMatchObject({ state: 'processed', outcome: 'added', ticketId });
});

test('merging keeps the source’s conversation and routes later mail on it to the target, marked as replied there', async ({
  testApp,
}) => {
  const w = await world(testApp);
  w.message();
  await w.poll();
  const again = w.message({ subject: 'Same problem, new mail' });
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
  const numberOf = async (id: string) =>
    Number((await w.rows('tickets', { id }))[0]!.number);
  // Nothing of the merged ticket changes any more, and merging it made nobody take part in it.
  const [merged] = await w.rows('tickets', { id: sourceId });
  const refused = async (response: { status: number; body: unknown }) => {
    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).toContain('TICKET_MERGED');
  };
  await refused(
    await send(w.admin, 'PATCH', `/tickets/${sourceId}`, {
      version: Number(merged!.lifecycleVersion),
      priority: 'urgent',
    }),
  );
  await refused(
    await send(w.admin, 'POST', `/lifecycles/tickets/${sourceId}/fire`, {
      transition: 'reopen',
      requestId: key(),
    }),
  );
  await refused(
    await send(w.admin, 'POST', `/tickets/${sourceId}/claim`, {
      version: Number(merged!.lifecycleVersion),
    }),
  );
  expect(
    await w.rows('ticketParticipants', { ticketId: sourceId }),
  ).toHaveLength(0);
  // No task or approval goes on it: pickers offer it as merged, and linking is refused.
  const options = (
    await send(
      w.admin,
      'GET',
      `/taskTicketOptions?q=${await numberOf(sourceId)}`,
    )
  ).body.data as { id: string; mergedIntoNumber: number | null }[];
  expect(options.find((one) => one.id === sourceId)?.mergedIntoNumber).toBe(
    await numberOf(targetId),
  );
  // The person who merged it, as the merge's own entry names them.
  const [mergeEntry] = await w.rows('ticketEntries', {
    ticketId: sourceId,
    action: 'merged',
  });
  const created = await send(w.admin, 'POST', '/tasks', {
    title: 'Look into it',
    ownerId: String(mergeEntry!.actorId),
  });
  expect(created.status).toBe(201);
  await refused(
    await send(
      w.admin,
      'PUT',
      `/tickets/${sourceId}/tasks/${String(created.body.data.id)}`,
    ),
  );
  // Closed straight away, never by way of Resolved: it went on in the target.
  const [closedStatus] = await w.rows('ticketSubstatuses', { key: 'closed' });
  expect((await w.rows('tickets', { id: sourceId }))[0]!.substatusId).toBe(
    closedStatus!.id,
  );
  const [closing] = await w.rows('ticketEntries', {
    ticketId: sourceId,
    action: 'statusChanged',
  });
  expect(closing!.changes).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ field: 'substatusId', to: closedStatus!.id }),
    ]),
  );
  // Each side's timeline names the other ticket by number, and the source's notice the target's.
  for (const [ticketId, other] of [
    [sourceId, targetId],
    [targetId, sourceId],
  ]) {
    const [entry] = await w.rows('ticketEntries', {
      ticketId,
      action: 'merged',
    });
    expect(entry!.changes).toEqual(
      expect.arrayContaining([
        { field: 'otherNumber', from: null, to: await numberOf(other!) },
      ]),
    );
  }
  expect(
    (await send(w.admin, 'GET', `/tickets/${sourceId}/mail`)).body.data
      .mergedIntoNumber,
  ).toBe(await numberOf(targetId));
  // The target names the tickets merged into it, a click away.
  expect(
    (await send(w.admin, 'GET', `/tickets/${targetId}`)).body.data.mergedFrom,
  ).toEqual([
    {
      id: sourceId,
      number: await numberOf(sourceId),
      title: expect.any(String),
      source: 'email',
    },
  ]);
  // No agent works on the merged ticket any more: asking for its summary queues nothing.
  const runsBefore = (await w.rows('supportAgentRuns', { ticketId: sourceId }))
    .length;
  await send(w.admin, 'POST', `/tickets/${sourceId}/agentNextStep`, {});
  expect(await w.rows('supportAgentRuns', { ticketId: sourceId })).toHaveLength(
    runsBefore,
  );
  // Each keeps what was written on it; the target gets the source's mail thread to answer by mail.
  const messages = async (ticketId: string) =>
    w.rows('ticketEntries', { ticketId, type: 'customerMessage' });
  expect(await messages(sourceId)).toHaveLength(1);
  expect(await messages(targetId)).toHaveLength(1);
  expect(
    await w.rows('supportMailThreads', { ticketId: targetId }),
  ).toHaveLength(1);
  // A reply to the source's mail goes on in the target, saying where it was written.
  w.message({ inReplyTo: again.message.internetMessageId });
  await w.poll();
  expect(await messages(sourceId)).toHaveLength(1);
  const later = await messages(targetId);
  expect(later).toHaveLength(2);
  expect(later.find((entry) => entry.changes)?.changes).toEqual([
    {
      field: 'repliedOnNumber',
      from: null,
      to: await numberOf(sourceId),
    },
  ]);
  // Answered on the target, the reply goes back to the mail the customer wrote: under the source's number, and once.
  expect(
    (await send(w.admin, 'GET', `/tickets/${targetId}`)).body.data.replyVia,
  ).toMatchObject({ id: sourceId, number: await numberOf(sourceId) });
  const sourceNumber = await numberOf(sourceId);
  w.sent.length = 0;
  expect(
    (
      await send(w.admin, 'POST', `/tickets/${targetId}/entries`, {
        type: 'reply',
        content: 'We are on it.',
      })
    ).status,
  ).toBe(201);
  await vi.waitFor(() =>
    expect(w.sent.at(-1)?.subject).toContain(`[#${sourceNumber}] `),
  );
  expect(w.sent).toHaveLength(1);
  // Sent through the target's own channels by choice, it goes under the target's number.
  w.sent.length = 0;
  expect(
    (
      await send(w.admin, 'POST', `/tickets/${targetId}/entries`, {
        type: 'reply',
        content: 'Following up here.',
        replyThroughId: targetId,
      })
    ).status,
  ).toBe(201);
  const targetNumber = await numberOf(targetId);
  await vi.waitFor(() =>
    expect(w.sent.at(-1)?.subject).toContain(`[#${targetNumber}] `),
  );
  // The agents reading the target read what the customer wrote on the source too, its opening words among them.
  const read = await conversationOf(
    testApp.application.container.resolve(databaseManagerToken).connection(),
    targetId,
  );
  expect(read.filter((entry) => entry.type === 'customerMessage')).toHaveLength(
    3,
  );
  // The source's own words reach them as well, not only what came in after the merge.
  const [sourceMessage] = await messages(sourceId);
  expect(read.some((entry) => entry.id === sourceMessage!.id)).toBe(true);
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
  // Once, so the tables' descriptions are read before counting.
  await w.poll();
  client.on('query', observe);
  try {
    await w.poll();
    // The enabled mailboxes, whether this one is the demo's, what still waits (to drop what the mailbox discarded), and
    // what it has yet to send.
    expect(statements.filter((sql) => /^select/i.test(sql))).toHaveLength(4);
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
  // Each row says which support mailbox it came to.
  expect(
    list.body.data.find(
      (m: { mailboxId: string }) => m.mailboxId === w.mailbox.id,
    )?.mailbox,
  ).toEqual({
    id: w.mailbox.id,
    address: w.mailboxAddress,
    displayName: 'Customer Support',
  });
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
  // An agent's set narrowed to the tickets they own or take part in, as an administrator may narrow it: every agent
  // handles every ticket otherwise.
  const stored = await w.database
    .connection()
    .query.selectFrom('authorizationPermissionSets')
    .select('grants')
    .where('key', '=', 'support-agent')
    .executeTakeFirstOrThrow();
  let grants: unknown = stored.grants;
  while (typeof grants === 'string') grants = JSON.parse(grants);
  const narrowed = (grants as Record<string, any>[]).map((grant) =>
    grant.resource.type === 'composite' &&
    grant.resource.id === 'support.tickets'
      ? {
          ...grant,
          actions: (grant.actions as Record<string, any>[]).map((one) =>
            one.action === 'handle'
              ? {
                  ...one,
                  policy: {
                    type: 'composite',
                    scopes: { tickets: 'support.ticketsInvolved' },
                  },
                }
              : one,
          ),
        }
      : grant,
  );
  const setKey = `mail-involved-${w.num}`;
  expect(
    (
      await send(w.admin, 'POST', '/authorization/permissionSets', {
        key: setKey,
        title: 'Agent on their own tickets',
        grants: narrowed,
      })
    ).status,
  ).toBe(201);
  const username = `mailagent${w.num}`;
  const password = 'Support-test-123!';
  expect(
    (
      await send(w.admin, 'POST', '/users', {
        username,
        email: `${username}@example.test`,
        name: 'Scoped agent',
        password,
        roleScopes: { app: [setKey] },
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
  // Sent after the answer.
  await vi.waitFor(() => expect(w.sent).toHaveLength(1));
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
