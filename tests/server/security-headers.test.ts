import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { BlockList } from 'node:net';
import os from 'node:os';
import path from 'node:path';

import type { Application } from '@nocobase/app-server/application';
import { resolveStandaloneAppRuntime } from '@nocobase/app-server/node';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import appRuntime from '../../server/runtime.js';
import {
  isFrameablePath,
  securityHeaders,
} from '../../server/support/security-headers.js';
import { clientAddressOf } from '../../server/support/client-address.js';
import { parseRange } from '../../server/config/security.js';

// The headers every response gets: the middleware on a router of its own, with routes standing in for the API, the
// pages, a sandboxed file and a response passed through from elsewhere.

async function routerWith(
  internalBasePath = '',
  frameAncestors: string[] | undefined = ['self'],
): Promise<Hono> {
  const router = new Hono();
  const app = {
    config: {
      get: (key: string) =>
        key === 'app.internalBasePath'
          ? internalBasePath
          : key === 'security'
            ? { frameAncestors }
            : undefined,
    },
  } as unknown as Application;
  await securityHeaders().register(router, app);
  router.get('/api/healthz', (c) => c.json({ data: { ok: true } }));
  router.get('/file', (c) => {
    c.header('Content-Security-Policy', "sandbox; default-src 'none'");
    return c.body('bytes');
  });
  router.get('/own-policy', (c) => {
    c.header(
      'Content-Security-Policy',
      'frame-ancestors https://partner.example',
    );
    c.header('X-Frame-Options', 'DENY');
    return c.body('x');
  });
  router.get('/own-referrer', (c) => {
    c.header('Referrer-Policy', 'no-referrer');
    return c.body('x');
  });
  // A fetched response's headers cannot be changed, as the Vite dev server's pages arrive through the proxy.
  router.get('/proxied', () => Response.redirect('https://example.com/', 302));
  router.get('*', (c) => c.html('<!doctype html><title>page</title>'));
  return router;
}

const frameHeaders = (response: Response) => ({
  nosniff: response.headers.get('x-content-type-options'),
  frameOptions: response.headers.get('x-frame-options'),
  policy: response.headers.get('content-security-policy'),
});

describe('security headers', () => {
  it.each(['/', '/login', '/settings/users', '/api/healthz', '/proxied'])(
    'leaves %s free for any site to embed by default, still unsniffable',
    async (path) => {
      const response = await (await routerWith('', [])).request(path);
      expect(frameHeaders(response)).toEqual({
        nosniff: 'nosniff',
        frameOptions: null,
        policy: null,
      });
    },
  );

  it("keeps a response's own policy as it is by default", async () => {
    const router = await routerWith('', []);
    expect(frameHeaders(await router.request('/file'))).toMatchObject({
      frameOptions: null,
      policy: "sandbox; default-src 'none'",
    });
    expect(frameHeaders(await router.request('/own-policy'))).toMatchObject({
      frameOptions: 'DENY',
      policy: 'frame-ancestors https://partner.example',
    });
  });

  it('tells other sites only which site a link came from, unless a response says otherwise', async () => {
    const router = await routerWith('', []);
    const policyOf = async (path: string) =>
      (await router.request(path)).headers.get('referrer-policy');
    expect(await policyOf('/api/healthz')).toBe(
      'strict-origin-when-cross-origin',
    );
    expect(await policyOf('/own-referrer')).toBe('no-referrer');
  });

  it('allows only the listed sites, without the older header that would shut them out', async () => {
    const router = await routerWith('', ['self', 'https://www.nocobase.com/']);
    expect(frameHeaders(await router.request('/login'))).toEqual({
      nosniff: 'nosniff',
      frameOptions: null,
      policy: "frame-ancestors 'self' https://www.nocobase.com",
    });
    expect(
      frameHeaders(await router.request('/support-request')),
    ).toMatchObject({ frameOptions: null, policy: null });
  });

  it.each([
    '/api/healthz',
    '/',
    '/login',
    '/device',
    '/settings/users',
    '/support-request/x',
  ])(
    'answers %s unsniffable and, limited to self, framed only by the application itself',
    async (path) => {
      const response = await (await routerWith()).request(path);
      expect(frameHeaders(response)).toEqual({
        nosniff: 'nosniff',
        frameOptions: 'SAMEORIGIN',
        policy: "frame-ancestors 'self'",
      });
    },
  );

  it.each(['/support-request', '/support-request/'])(
    'leaves the web form %s free for another site to embed, still unsniffable',
    async (path) => {
      const response = await (await routerWith()).request(path);
      expect(response.status).toBe(200);
      expect(frameHeaders(response)).toEqual({
        nosniff: 'nosniff',
        frameOptions: null,
        policy: null,
      });
    },
  );

  it('finds the web form below the internal base path', async () => {
    const router = await routerWith('/main');
    expect(
      frameHeaders(await router.request('/main/support-request')),
    ).toMatchObject({
      frameOptions: null,
      policy: null,
    });
    expect(frameHeaders(await router.request('/main/login'))).toMatchObject({
      frameOptions: 'SAMEORIGIN',
    });
  });

  // The browser keeps an address's percent-encoding, so the client does not take `/support%2Drequest` for the form
  // and would show a signed-in customer the portal inside another site's page. Only the standard spellings are
  // frameable.
  it.each([
    '/support%2Drequest',
    '/support%2drequest',
    '/%73upport-request',
    '/support-request%2F',
    '/support-request%2f',
    '/support%2Drequest/',
  ])(
    'keeps the encoded spelling %s of the web form from another site',
    async (path) => {
      const router = await routerWith();
      expect(frameHeaders(await router.request(path))).toEqual({
        nosniff: 'nosniff',
        frameOptions: 'SAMEORIGIN',
        policy: "frame-ancestors 'self'",
      });
      const below = await routerWith('/main');
      expect(frameHeaders(await below.request(`/main${path}`))).toMatchObject({
        frameOptions: 'SAMEORIGIN',
        policy: "frame-ancestors 'self'",
      });
    },
  );

  it('finds the standard web form below an encoded spelling of the base path only by its exact path', async () => {
    const router = await routerWith('/main');
    expect(
      frameHeaders(await router.request('/main/support-request/')),
    ).toMatchObject({ frameOptions: null, policy: null });
    expect(
      frameHeaders(await router.request('/%6Dain/support-request')),
    ).toMatchObject({ frameOptions: 'SAMEORIGIN' });
  });

  it("adds the frame rule to a sandboxed file's own policy and keeps one that names its own", async () => {
    const router = await routerWith();
    expect(frameHeaders(await router.request('/file'))).toEqual({
      nosniff: 'nosniff',
      frameOptions: 'SAMEORIGIN',
      policy: "sandbox; default-src 'none'; frame-ancestors 'self'",
    });
    expect(frameHeaders(await router.request('/own-policy'))).toEqual({
      nosniff: 'nosniff',
      frameOptions: 'DENY',
      policy: 'frame-ancestors https://partner.example',
    });
  });

  it('decorates a response whose headers cannot be changed by copying it', async () => {
    const response = await (await routerWith()).request('/proxied');
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('https://example.com/');
    expect(frameHeaders(response)).toEqual({
      nosniff: 'nosniff',
      frameOptions: 'SAMEORIGIN',
      policy: "frame-ancestors 'self'",
    });
  });

  it('knows only the web form as frameable', () => {
    expect(isFrameablePath('/support-request')).toBe(true);
    expect(isFrameablePath('/support-requests')).toBe(false);
    expect(isFrameablePath('/api/support-request')).toBe(false);
    expect(isFrameablePath('/support%2Drequest')).toBe(false);
  });
});

describe('whom a request came from', () => {
  const trusted = new BlockList();
  trusted.addSubnet('10.0.0.0', 8, 'ipv4');
  trusted.addAddress('::1', 'ipv6');

  it.each([
    // A visitor's own header is not believed.
    ['203.0.113.9', '198.51.100.1', '203.0.113.9'],
    ['203.0.113.9', undefined, '203.0.113.9'],
    // The proxy's word is, and what the visitor wrote before it is not.
    ['10.0.0.2', '198.51.100.1', '198.51.100.1'],
    ['10.0.0.2', '1.2.3.4, 198.51.100.1', '198.51.100.1'],
    ['10.0.0.2', '1.2.3.4, 198.51.100.1, 10.0.0.7', '198.51.100.1'],
    ['::ffff:10.0.0.2', '198.51.100.1:4711', '198.51.100.1'],
    ['::1', '[2001:db8::5]:443', '2001:db8::5'],
    // Nothing usable: the proxy itself.
    ['10.0.0.2', undefined, '10.0.0.2'],
    ['10.0.0.2', '198.51.100.1, unknown', '10.0.0.2'],
  ])('%s forwarding %s is %s', (connection, forwarded, expected) => {
    expect(clientAddressOf(connection, forwarded, trusted)).toBe(expected);
  });

  it.each([
    ['10.0.0.0/8', true],
    ['127.0.0.1', true],
    ['fd00::/8', true],
    ['10.0.0.0/33', false],
    ['10.0.0.0/', false],
    ['proxy.internal', false],
    [7, false],
  ])('takes %s as a proxy: %s', (value, taken) => {
    expect(parseRange(value) !== null).toBe(taken);
  });
});

describe('security.frameAncestors', () => {
  let root: string;
  beforeAll(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'security-config-'));
  });
  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
  });

  async function load(source: string) {
    const configPath = path.join(root, `${crypto.randomUUID()}.yml`);
    await writeFile(configPath, source);
    const { config } = await resolveStandaloneAppRuntime(appRuntime, {
      rootDir: path.resolve(import.meta.dirname, '../..'),
      configPath,
      env: { AUTH_SECRET: 'test-auth-secret-at-least-32-characters' },
    });
    const issues = (await config.validate()).filter((issue) =>
      issue.path.startsWith('security'),
    );
    return {
      value: config.get<unknown>('security.frameAncestors'),
      issues: issues.map((issue) => issue.path),
    };
  }

  it('is empty until set, and accepts what the example shows', async () => {
    const example = await readFile(
      new URL('../../config.example.yml', import.meta.url),
      'utf8',
    );
    expect(await load(example)).toEqual({ value: [], issues: [] });
    const enabled = example.replace(
      /^# security:\n#( {3}frameAncestors: .*)$/mu,
      'security:\n$1',
    );
    expect(await load(enabled)).toEqual({
      value: ['self', 'https://www.nocobase.com'],
      issues: [],
    });
  });

  it.each([
    'https://www.nocobase.com/page',
    "https://a.example; x 'none'",
    '*',
  ])('refuses %s, which is not a site address', async (source) => {
    const { issues } = await load(
      `security:\n  frameAncestors: [${JSON.stringify(source)}]\n`,
    );
    expect(issues).toEqual(['security.frameAncestors']);
  });
});
