import { randomUUID } from 'node:crypto';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { mailServiceToken } from '@nocobase/app-plugin-mail/server';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect, vi } from 'vitest';
import { send } from '../helpers/support-mail-world.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    mail: { providers: {} },
  },
});

const authorization = {
  type: 'missing',
  name: 'missing',
  initialSyncReceivedAfter: '2026-01-01T00:00:00Z',
};
const connection = {
  ...authorization,
  address: 'mail@example.test',
  password: randomUUID(),
};
const draft = {
  accountId: 'not-a-uuid',
  identityId: randomUUID(),
  idempotencyKey: randomUUID(),
};

test('mail access is checked before provider and draft validation', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const username = `ordinary${randomUUID().slice(0, 8)}`;
  const password = `Test!${randomUUID()}`;
  await send(admin, 'POST', '/users', {
    username,
    email: `${username}@example.test`,
    name: 'Ordinary',
    password,
    roleScopes: { app: [] },
  });
  const member = await signIn(testApp, { username, password });
  for (const [path, body] of [
    ['/me/mail/accounts/connect', connection],
    ['/me/mail/authorizations', authorization],
    ['/mail/messages/saveDraft', draft],
  ] as const) {
    const result = await send(member, 'POST', path, body);
    expect({ path, status: result.status }).toEqual({ path, status: 403 });
  }
});

test('unknown and unconfigured providers explain the missing configuration', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  for (const [path, body] of [
    ['/me/mail/accounts/connect', connection],
    ['/me/mail/authorizations', authorization],
    [
      '/me/mail/accounts/connect',
      { ...connection, type: 'imap-smtp', name: 'imap-smtp' },
    ],
    [
      '/me/mail/authorizations',
      { ...authorization, type: 'gmail', name: 'gmail' },
    ],
  ] as const) {
    const result = await send(admin, 'POST', path, body);
    expect({ path, status: result.status }).toEqual({ path, status: 400 });
    expect(result.body.error).toMatchObject({
      domain: 'mail',
      status: 'FAILED_PRECONDITION',
      reason: 'MAIL_PROVIDER_UNAVAILABLE',
      message: expect.stringContaining('not configured'),
      localizedMessage: { message: expect.stringContaining('not configured') },
    });
  }
});

test('only a well-formed account ID reaches the draft service', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const mail = testApp.application.container.resolve(mailServiceToken);
  const save = vi.spyOn(mail, 'saveDraft');
  const bad = await send(admin, 'POST', '/mail/messages/saveDraft', draft);
  expect(bad.status).toBe(400);
  expect(bad.body.error).toMatchObject({
    status: 'INVALID_ARGUMENT',
    reason: 'INVALID_INPUT',
    fieldViolations: [{ field: 'accountId' }],
  });
  expect(save).not.toHaveBeenCalled();

  const missing = await send(admin, 'POST', '/mail/messages/saveDraft', {
    ...draft,
    accountId: randomUUID(),
  });
  expect(save).toHaveBeenCalledOnce();
  expect(missing.status).toBe(400);
  expect(missing.body.error.reason).toBe('MAIL_ACCOUNT_NOT_FOUND');
});

test('configured providers retain OAuth startup and unexpected server failures', async ({
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  testApp.application.config.mergeDefaults({
    mail: {
      providers: {
        google: { type: 'gmail', clientId: 'test', clientSecret: randomUUID() },
        inbox: {
          type: 'imap-smtp',
          imap: { host: 'imap.example.test', port: 993, secure: true },
          smtp: { host: 'smtp.example.test', port: 465, secure: true },
        },
      },
    },
  });
  await testApp.application.config.reload();
  const started = await send(admin, 'POST', '/me/mail/authorizations', {
    ...authorization,
    type: 'gmail',
    name: 'google',
  });
  expect(started.status).toBe(201);
  expect(started.body.data.authorizationUrl).toMatch(/^https:\/\//);

  const mail = testApp.application.container.resolve(mailServiceToken);
  const connect = vi
    .spyOn(mail, 'connectAccount')
    .mockRejectedValueOnce(new Error('Unexpected internal failure'));
  const failed = await send(admin, 'POST', '/me/mail/accounts/connect', {
    ...connection,
    type: 'imap-smtp',
    name: 'inbox',
  });
  expect(connect).toHaveBeenCalledOnce();
  expect(failed.status).toBe(500);
  expect(failed.body.error.reason).toBe('INTERNAL_ERROR');
  expect(failed.body.error.message).not.toContain(
    'Unexpected internal failure',
  );
});
