import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SlackGateway } from '../../server/gateway.js';

// What the gateway makes of Slack's answers, against a local server.

let server: Server;
let base = '';
/** What the gateway posted to `chat.postMessage`, as Slack received it. */
const posted: Record<string, string>[] = [];
beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.url?.startsWith('/api/chat.postMessage')) {
      let body = '';
      request.on('data', (chunk: Buffer) => {
        body += chunk.toString();
      });
      request.on('end', () => {
        posted.push(Object.fromEntries(new URLSearchParams(body)));
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify({ ok: true, ts: '1700000000.000100' }));
      });
      return;
    }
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

  it('posts a colored notification with its header above the bar and the rest inside, and one without as blocks', async () => {
    posted.length = 0;
    const header = {
      type: 'header',
      text: { type: 'plain_text', text: 'Hi', emoji: false },
    };
    const section = {
      type: 'section',
      text: { type: 'plain_text', text: 'Body', emoji: false },
    };
    const blocks = [header, section];
    expect(
      await gateway().notify({
        channel: 'CSUPPORT',
        text: 'Hi',
        blocks,
        color: '#e5484d',
      }),
    ).toBe('1700000000.000100');
    await gateway().notify({ channel: 'CSUPPORT', text: 'Hi', blocks });
    expect(posted[0]).toMatchObject({ channel: 'CSUPPORT', text: 'Hi' });
    // With blocks of its own the message no longer shows `text`, so the title appears once.
    expect(JSON.parse(posted[0]!.blocks!)).toEqual([header]);
    expect(JSON.parse(posted[0]!.attachments!)).toEqual([
      { color: '#e5484d', blocks: [section] },
    ]);
    expect(JSON.parse(posted[1]!.blocks!)).toEqual(blocks);
    expect(posted[1]!.attachments).toBeUndefined();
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
