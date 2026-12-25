import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';

import { describe, expect, it } from 'vitest';

import {
  guardedLookup,
  isBlockedAddress,
  TARGET_BLOCKED,
  targetProblem,
} from '../../server/providers/support-webhooks/target.js';
import { isDemoWebhookTarget } from '../../server/providers/support-webhooks/service.js';

describe('where a webhook may go', () => {
  it("knows the demo dataset's made-up receivers by their reserved domain, and nothing else", () => {
    expect(
      isDemoWebhookTarget('https://itsm.huaxin.demo.example/hooks/x'),
    ).toBe(true);
    expect(isDemoWebhookTarget('https://demo.example/hook')).toBe(true);
    for (const target of [
      'https://hooks.example.com/in',
      'https://demo.example.com/hook',
      'https://notdemo.example/hook',
      'https://example.test/demo.example',
      'not a url',
    ])
      expect([target, isDemoWebhookTarget(target)]).toEqual([target, false]);
  });

  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '::1',
    '::',
    'fe80::1',
    'fd00::1',
    '::ffff:127.0.0.1',
    '::ffff:169.254.169.254',
    '64:ff9b::a00:1',
    // Every IPv4-mapped address, a public one included, and the other prefixes that lead back to IPv4 or a site.
    '::ffff:8.8.8.8',
    '64:ff9b:1::a00:1',
    '100::1',
    '2002:7f00:1::1',
    'fec0::1',
    '168.63.129.16',
    '::10.0.0.1',
    'not-an-address',
  ])('refuses %s', (address) => {
    expect(isBlockedAddress(address)).toBe(true);
  });

  it.each([
    '8.8.8.8',
    '93.184.216.34',
    '1.1.1.1',
    '2606:4700:4700::1111',
    '2001:4860:4860::8888',
  ])('accepts %s', (address) => {
    expect(isBlockedAddress(address)).toBe(false);
  });

  it('asks for HTTPS and a public host unless private targets are allowed', () => {
    expect(targetProblem('https://hooks.example.com/a', false)).toBeNull();
    expect(targetProblem('http://hooks.example.com/a', false)).toBe(
      'HTTPS_REQUIRED',
    );
    expect(targetProblem('https://127.0.0.1/a', false)).toBe(TARGET_BLOCKED);
    expect(targetProblem('https://[::1]/a', false)).toBe(TARGET_BLOCKED);
    expect(targetProblem('https://2130706433/a', false)).toBe(TARGET_BLOCKED);
    expect(targetProblem('https://localhost/a', false)).toBe(TARGET_BLOCKED);
    expect(targetProblem('https://a.localhost/a', false)).toBe(TARGET_BLOCKED);
    expect(targetProblem('https://localhost./a', false)).toBe(TARGET_BLOCKED);
    expect(targetProblem('https://a.localhost./a', false)).toBe(TARGET_BLOCKED);
    expect(targetProblem('https://[::ffff:8.8.8.8]/a', false)).toBe(
      TARGET_BLOCKED,
    );
    expect(targetProblem('https://localhost.example.com/a', false)).toBeNull();
    expect(targetProblem('ftp://hooks.example.com', false)).toBe('INVALID_URL');
    expect(targetProblem('https://a:b@hooks.example.com', false)).toBe(
      'INVALID_URL',
    );
    expect(targetProblem('nonsense', false)).toBe('INVALID_URL');
    expect(targetProblem('http://127.0.0.1:9000/a', true)).toBeNull();
    expect(targetProblem('ftp://127.0.0.1', true)).toBe('INVALID_URL');
  });

  it('stops a real request before it reaches a private address behind a name', async () => {
    // Something is listening there, so only the check can be what stops it.
    let reached = false;
    const server = createServer((_request, response) => {
      reached = true;
      response.end();
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const { port } = server.address() as AddressInfo;
    const code = await new Promise<unknown>((resolve) => {
      const outgoing = request(
        `http://localhost:${port}/`,
        { method: 'POST', agent: false, lookup: guardedLookup },
        () => resolve('answered'),
      );
      outgoing.on('error', (error: NodeJS.ErrnoException) => {
        resolve(error.code);
      });
      outgoing.end();
    });
    await new Promise((resolve) => server.close(resolve));
    expect(code).toBe(TARGET_BLOCKED);
    expect(reached).toBe(false);
  });

  it('refuses a name that resolves to a private address when connecting', async () => {
    const code = await new Promise<unknown>((resolve) => {
      guardedLookup('localhost', { all: true }, (error) => {
        resolve(error?.code);
      });
    });
    expect(code).toBe(TARGET_BLOCKED);
  });
});
