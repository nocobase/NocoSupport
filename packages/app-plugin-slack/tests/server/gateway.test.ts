import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { SlackGateway } from '../../server/gateway.js';

// What the gateway makes of Slack's answers, against a local server.

let server: Server;
let base = '';
let redirected = false;
/** What the gateway posted to `chat.postMessage`, as Slack received it. */
const posted: Record<string, string>[] = [];
beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.url === '/files/redirect') {
      response.writeHead(302, { location: '/files/target' });
      response.end();
      return;
    }
    if (request.url === '/files/target') redirected = true;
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
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

const gateway = () =>
  new SlackGateway({ botToken: 'xoxb', appToken: 'xapp' }, `${base}/api/`);

describe('the Slack gateway', () => {
  it('cancels the SDK transport while waiting for Slack', async () => {
    const controller = new AbortController();
    const transport = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((_url, init) => {
        const signal = init?.signal;
        if (!signal) return Promise.reject(new Error('Missing signal'));
        controller.abort();
        return Promise.reject(signal.reason);
      });
    await expect(
      gateway().notify(
        { channel: 'CSUPPORT', text: 'Hi', blocks: [] },
        controller.signal,
      ),
    ).rejects.toMatchObject({ code: 'UNREACHABLE' });
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  });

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

  it('sends the bot token to the Slack file origin and accepts exactly the limit', async () => {
    const url = 'https://files.slack.com/files-pri/F1/report';
    const request = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('bytes'));
    const slack = new SlackGateway(
      { botToken: 'xoxb', appToken: 'xapp' },
      undefined,
    );
    const file = await slack.download({
      id: 'F1',
      url,
      mimeType: null,
      maxBytes: 5,
    });
    expect(String(file.bytes)).toBe('bytes');
    expect(request).toHaveBeenCalledWith(
      new URL(url),
      expect.objectContaining({
        headers: { authorization: 'Bearer xoxb' },
      }),
    );
  });

  it('rejects untrusted file addresses before fetching', async () => {
    const request = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response());
    for (const url of [
      'invalid',
      'http://files.slack.com/file',
      'https://files.slack.com.example/file',
      'https://files.slack.com@other.example/file',
      'https://user@files.slack.com/file',
      'https://files.slack.com:8443/file',
      'blob:https://files.slack.com/file',
      'http://127.0.0.1:1/file',
    ]) {
      await expect(
        gateway().download({ id: 'F1', url, mimeType: null }),
      ).rejects.toMatchObject({ code: 'FILE_NOT_FETCHED' });
    }
    expect(request).not.toHaveBeenCalled();
  });

  it('also checks the address returned by files.info before downloading', async () => {
    const request = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json({
        ok: true,
        file: { url_private_download: 'https://other.example/file' },
      }),
    );
    await expect(
      gateway().download({ id: 'F1', url: null, mimeType: null }),
    ).rejects.toMatchObject({ code: 'FILE_NOT_FETCHED' });
    expect(request).toHaveBeenCalledOnce();
  });

  it('does not follow even a same-origin redirect', async () => {
    await expect(
      gateway().download({
        id: 'F1',
        url: `${base}/files/redirect`,
        mimeType: null,
      }),
    ).rejects.toMatchObject({ code: 'UNREACHABLE' });
    expect(redirected).toBe(false);
  });

  it('aborts the download when the 15-second deadline expires', async () => {
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockReturnValueOnce(AbortSignal.abort());
    await expect(
      gateway().download({
        id: 'F1',
        url: `${base}/files/F1`,
        mimeType: null,
      }),
    ).rejects.toMatchObject({ code: 'UNREACHABLE' });
    expect(timeout).toHaveBeenCalledWith(15_000);
  });

  it('cancels an unknown-length stream on the first chunk over the limit', async () => {
    const cancel = vi.fn();
    let remaining = 3;
    const pull = vi.fn(
      (controller: ReadableStreamDefaultController<Uint8Array>) => {
        controller.enqueue(new Uint8Array(3));
        if (--remaining === 0) controller.close();
      },
    );
    const body = new ReadableStream({ pull, cancel }, { highWaterMark: 0 });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body));
    await expect(
      gateway().download({
        id: 'F1',
        url: `${base}/files/F1`,
        mimeType: null,
        maxBytes: 5,
      }),
    ).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' });
    expect(pull).toHaveBeenCalledTimes(2);
    expect(cancel).toHaveBeenCalledOnce();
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
