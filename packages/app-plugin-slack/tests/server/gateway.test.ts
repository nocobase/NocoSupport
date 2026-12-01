import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SlackGateway } from '../../server/gateway.js';

// What the gateway makes of Slack's answers, against a local server.

let server: Server;
let base = '';
beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.url?.startsWith('/files/big')) {
      response.setHeader('content-type', 'text/plain');
      response.end('x'.repeat(100));
      return;
    }
    if (request.url?.startsWith('/files/page')) {
      response.setHeader('content-type', 'text/html');
      response.end('<html></html>');
      return;
    }
    response.setHeader('content-type', 'application/octet-stream');
    response.end('bytes');
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

const gateway = () =>
  new SlackGateway({ botToken: 'xoxb', appToken: 'xapp' }, `${base}/api/`);

describe('the Slack gateway', () => {
  it('tells a server it cannot reach from one that refused', async () => {
    const away = new SlackGateway(
      { botToken: 'xoxb', appToken: 'xapp' },
      'http://127.0.0.1:1/api/',
    );
    await expect(away.bot()).rejects.toMatchObject({ code: 'UNREACHABLE' });
  });

  it('downloads a file within the limit, keeping the type Slack said it was', async () => {
    const file = await gateway().download({
      id: 'F1',
      url: `${base}/files/F1/a.csv`,
      mimeType: 'text/csv',
      maxBytes: 10,
    });
    expect(file).toMatchObject({ mimeType: 'text/csv' });
    expect(String(file.bytes)).toBe('bytes');
  });

  it('refuses a file larger than allowed, and a sign-in page in place of a file', async () => {
    await expect(
      gateway().download({
        id: 'F2',
        url: `${base}/files/big`,
        mimeType: null,
        maxBytes: 10,
      }),
    ).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' });
    await expect(
      gateway().download({
        id: 'F3',
        url: `${base}/files/page`,
        mimeType: 'image/png',
      }),
    ).rejects.toMatchObject({ code: 'missing_scope' });
  });
});
