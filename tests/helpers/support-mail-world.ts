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
import { databaseManagerToken } from '@nocobase/db';
import { expect, vi } from 'vitest';
import { supportMailToken } from '../../server/providers/support-mail.js';
import { SupportMailService } from '../../server/providers/support-mail/service.js';
import { lifecycleRuntimeToken } from '../../server/providers/lifecycles.js';
import type { IncomingMail } from '../../server/providers/support-mail/contracts.js';

// A company and contact with a mailbox over a fake Mail plugin, for tests of what goes through support mail.

export type Session = Awaited<ReturnType<typeof signIn>>;
export const key = () => `${Date.now()}.${randomUUID()}`;
export async function send(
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
  // A 204 has no body to read.
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : null) as any,
  };
}
let n = 0;
export async function world(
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
  // What loading a message's body gives, by message id.
  const loads = new Map<string, Partial<MailMessage>>();
  const sent: MailComposeInput[] = [];
  const submissions: any[] = [];
  const syncRuns: any[] = [];
  let failSend = false;
  const mock = {
    listProviders: vi.fn(async () => []),
    // A synchronization that is over at once; a test that needs one under way says so.
    startSync: vi.fn(async () => ({ id: 'sync', status: 'completed' })),
    getSyncRun: vi.fn(async (_ctx, id) => {
      const run = syncRuns.find((one) => one.id === id);
      return run ?? { id: 'sync', status: 'completed' };
    }),
    // The mailbox's runs as the mailbox's page reads them, newest first; a test adds what it needs to `syncRuns`.
    listSyncRunsPage: vi.fn(async () => ({
      items: syncRuns,
      total: syncRuns.length,
    })),
    retrySyncRun: vi.fn(async (_ctx, id) => {
      const run = syncRuns.find((one) => one.id === id);
      run.status = 'pending';
      return run;
    }),
    cancelSyncRun: vi.fn(async (_ctx, id) => {
      const run = syncRuns.find((one) => one.id === id);
      run.status = 'cancelled';
      return run;
    }),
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
    // The folders a message can be in: the inbox, and where mail set aside goes. A message's `folderIds` name them by
    // the provider's id, not the folder's own.
    listFolders: vi.fn(async () => [
      {
        id: 'folder-inbox',
        accountId,
        providerFolderId: 'inbox',
        type: 'inbox',
        name: 'Inbox',
        kind: 'folder',
      },
      {
        id: 'folder-trash',
        accountId,
        providerFolderId: 'trash',
        type: 'trash',
        name: 'Trash',
        kind: 'folder',
      },
      {
        id: 'folder-spam',
        accountId,
        providerFolderId: 'spam',
        type: 'junk',
        name: 'Spam',
        kind: 'folder',
      },
    ]),
    // Loading a body Mail left out: as it stands, unless a test has said what loading it gives.
    retryMessageContent: vi.fn(async (_ctx, _accountId, id) => {
      const item = incoming.find((entry) => entry.message.id === id);
      if (!item) throw new Error('missing message');
      const loaded = loads.get(id);
      if (loaded) item.message = { ...item.message, ...loaded };
      return item.message;
    }),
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
  // Tests drive each poll explicitly. The app's 15-second job would otherwise
  // use this one account's mock for every mailbox left by earlier tests.
  const pollAccount = service.poll.bind(service);
  vi.spyOn(service, 'poll').mockImplementation(async (id) => {
    if (id !== undefined) await pollAccount(id);
  });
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
    num,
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
    loads,
    sent,
    submissions,
    syncRuns,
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
