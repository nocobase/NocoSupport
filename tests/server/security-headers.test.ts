import type { Application } from '@nocobase/app-server/application';
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';

import {
  isFrameablePath,
  securityHeaders,
} from '../../server/support/security-headers.js';

// The headers every response gets: the middleware on a router of its own, with routes standing in for the API, the
// pages, a sandboxed file and a response passed through from elsewhere.

async function routerWith(internalBasePath = ''): Promise<Hono> {
  const router = new Hono();
  const app = {
    config: {
      get: (key: string) =>
        key === 'app.internalBasePath' ? internalBasePath : undefined,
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
  it.each([
    '/api/healthz',
    '/',
    '/login',
    '/device',
    '/settings/users',
    '/support-request/x',
  ])(
    'answers %s unsniffable and framed only by the application itself',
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
