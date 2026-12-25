import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { createDatabaseTest } from '@nocobase/app-testing/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { isConnectionsError } from '../../server/errors.js';
import {
  connectionFetch,
  OutboundRequestError,
  outboundPolicy,
  outboundProblem,
} from '../../server/outbound.js';
import { createService, migrations } from '../helpers/fixtures.js';

describe('addresses typed into a connection', () => {
  it('takes a public https address and nothing that could carry a request elsewhere', () => {
    expect(outboundProblem('https://acme.atlassian.net', false)).toBeNull();
    expect(outboundProblem('https://studio.example.com/main', false)).toBeNull();
    expect(outboundProblem('http://acme.atlassian.net', false)).toBe(
      'HTTPS_REQUIRED',
    );
    for (const value of [
      'https://127.0.0.1',
      'https://10.1.2.3',
      'https://169.254.169.254',
      'https://192.168.0.1',
      'https://[::1]',
      'https://[::ffff:127.0.0.1]',
      'https://localhost',
      'https://api.localhost',
      'https://localhost.',
      'https://168.63.129.16',
      'https://[::ffff:8.8.8.8]',
      'https://[::a00:1]',
      'https://[64:ff9b:1::a00:1]',
      'https://[2002:7f00:1::1]',
      'https://[fec0::1]',
      'https://[100::1]',
    ])
      expect([value, outboundProblem(value, false)]).toEqual([value, 'TARGET_BLOCKED']);
    for (const value of [
      'https://acme.atlassian.net/#',
      'https://acme.atlassian.net/api/healthz?',
      'https://acme.atlassian.net/?x=1',
      'https://user:pass@acme.atlassian.net',
    ])
      expect([value, outboundProblem(value, false)]).toEqual([value, 'URL_PARTS_NOT_ALLOWED']);
    expect(outboundProblem('ftp://acme.atlassian.net', false)).toBe(
      'INVALID_URL',
    );
    // Allowed for development and tests: plain HTTP and this machine, but never a query or fragment.
    expect(outboundProblem('http://127.0.0.1:1234/main', true)).toBeNull();
    expect(outboundProblem('http://127.0.0.1:1234/main/#', true)).toBe(
      'URL_PARTS_NOT_ALLOWED',
    );
  });
});

describe('requests to a connection', () => {
  let server: Server;
  let origin = '';
  beforeAll(async () => {
    server = createServer((request, response) => {
      if (request.url === '/redirect') {
        response.writeHead(302, { location: 'https://elsewhere.test/' });
        response.end();
        return;
      }
      if (request.url === '/endless') {
        const chunk = Buffer.alloc(1024 * 1024);
        const write = () => {
          while (!response.destroyed && response.write(chunk));
        };
        response.on('drain', write);
        write();
        return;
      }
      let body = '';
      request.on('data', (chunk: Buffer) => (body += chunk.toString()));
      request.on('end', () => {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(
          JSON.stringify({
            method: request.method,
            url: request.url,
            key: request.headers['x-api-key'],
            type: request.headers['content-type'],
            body,
          }),
        );
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    outboundPolicy.allowPrivateTargets = false;
    await new Promise((resolve) => server.close(resolve));
  });

  it('refuses this machine unless allowed, and never follows a redirect', async () => {
    outboundPolicy.allowPrivateTargets = false;
    await expect(connectionFetch(`${origin}/x`)).rejects.toSatisfy(
      (error) =>
        error instanceof OutboundRequestError &&
        error.code === 'HTTPS_REQUIRED',
    );

    outboundPolicy.allowPrivateTargets = true;
    const answered = await connectionFetch(`${origin}/rest?fields=a`, {
      method: 'POST',
      headers: { 'x-api-key': 'k', 'content-type': 'application/json' },
      body: JSON.stringify({ a: 1 }),
    });
    expect(answered.status).toBe(200);
    expect(await answered.json()).toEqual({
      method: 'POST',
      url: '/rest?fields=a',
      key: 'k',
      type: 'application/json',
      body: '{"a":1}',
    });
    const form = new FormData();
    form.append('file', new Blob(['hello']), 'a.txt');
    const uploaded = (await (
      await connectionFetch(`${origin}/upload`, { method: 'POST', body: form })
    ).json()) as { type: string; body: string };
    expect(uploaded.type).toMatch(/^multipart\/form-data; boundary=/u);
    expect(uploaded.body).toContain('hello');

    await expect(connectionFetch(`${origin}/redirect`)).rejects.toSatisfy(
      (error) =>
        error instanceof OutboundRequestError && error.code === 'REDIRECT',
    );
    // An answer without end is given up on, not kept in memory.
    await expect(connectionFetch(`${origin}/endless`)).rejects.toSatisfy(
      (error) =>
        error instanceof OutboundRequestError &&
        error.code === 'RESPONSE_TOO_LARGE',
    );
  });
});

const test = createDatabaseTest({ migrations });

test('a connection sent to another address needs its secrets again', async ({
  connection,
}) => {
  const { service, registry } = createService(connection);
  registry.register({
    id: 'addressed',
    secretFields: ['token', 'webhookSecret'],
    settingsSchema: z.object({ site: z.string(), label: z.string() }),
    credentialTarget: {
      of: (settings) => String(settings.site),
      secrets: ['token'],
    },
    test: () => Promise.resolve({ identity: {} }),
  });
  const created = await service.create({
    platform: 'addressed',
    settings: { site: 'https://a.example.com', label: 'A' },
    secrets: { token: 't-1', webhookSecret: 'w-1' },
  });
  // Another setting, same address: the saved token stays.
  await service.update(created.id, {
    settings: { site: 'https://a.example.com', label: 'B' },
  });
  // Another address without the token: refused, and nothing saved.
  await expect(
    service.update(created.id, {
      settings: { site: 'https://b.example.com', label: 'B' },
      secrets: { webhookSecret: 'w-2' },
    }),
  ).rejects.toSatisfy((error) => isConnectionsError(error, 'SECRETS_REQUIRED'));
  expect((await service.get(created.id))?.settings.site).toBe(
    'https://a.example.com',
  );
  // With the token typed again it is saved.
  await service.update(created.id, {
    settings: { site: 'https://b.example.com', label: 'B' },
    secrets: { token: 't-2' },
  });
  expect((await service.open(created.id))?.secrets).toEqual({
    token: 't-2',
    webhookSecret: 'w-1',
  });
});
