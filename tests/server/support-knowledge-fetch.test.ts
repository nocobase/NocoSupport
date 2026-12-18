import { createServer, IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  brotliCompressSync,
  constants,
  deflateSync,
  gzipSync,
} from 'node:zlib';

import { afterEach, expect, it, onTestFinished, vi } from 'vitest';

import { createFetcher } from '../../server/support/knowledge-sources/fetch.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function startFetch() {
  const received = Promise.withResolvers<ServerResponse>();
  const closed = Promise.withResolvers<void>();
  const site = createServer((_request, response) => {
    response.once('close', () => closed.resolve());
    received.resolve(response);
  });
  await new Promise<void>((resolve) => site.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => {
    site.close();
    site.closeAllConnections();
  });
  const url = `http://127.0.0.1:${(site.address() as AddressInfo).port}/`;
  const result = createFetcher({ allowPrivate: true }).text(url);
  return { result, response: await received.promise, closed: closed.promise };
}

const encodings = [
  { encoding: 'gzip', compress: gzipSync },
  { encoding: 'deflate', compress: deflateSync },
  {
    encoding: 'br',
    compress: (body: string) =>
      brotliCompressSync(body, {
        params: { [constants.BROTLI_PARAM_QUALITY]: 1 },
      }),
  },
];

it.each(encodings)(
  'stops the $encoding decoder and closes an oversized response',
  async ({ encoding, compress }) => {
    const { result, response, closed } = await startFetch();
    const pipe = vi.spyOn(IncomingMessage.prototype, 'pipe');
    response.setHeader('content-encoding', encoding);
    // Leave the connection open and more output buffered in the decoder.
    response.write(compress('a'.repeat(4_000_000)));
    await expect(result).rejects.toMatchObject({ code: 'FETCH_TOO_LARGE' });
    expect(pipe.mock.results[0]?.value.destroyed).toBe(true);
    await closed;
  },
);

it.each(encodings)(
  'reads $encoding text at the decoded byte limit',
  async ({ encoding, compress }) => {
    const { result, response } = await startFetch();
    const body = '文'.repeat(1_000_000);
    response.setHeader('content-encoding', encoding);
    response.end(compress(body));
    expect((await result).body).toBe(body);
  },
);

it.each([
  [503, 'text/html', 'FETCH_STATUS'],
  [200, 'image/png', 'FETCH_NOT_TEXT'],
] as const)(
  'closes an unfinished %i %s response immediately',
  async (status, type, code) => {
    const { result, response, closed } = await startFetch();
    response.writeHead(status, { 'content-type': type });
    response.flushHeaders();
    await expect(result).rejects.toMatchObject({ code });
    await closed;
  },
);

it('closes a response with an oversized content-length before reading the body', async () => {
  const { result, response, closed } = await startFetch();
  response.setHeader('content-length', 3_000_001);
  response.flushHeaders();
  await expect(result).rejects.toMatchObject({ code: 'FETCH_TOO_LARGE' });
  await closed;
});

it('closes an unfinished response when decompression fails', async () => {
  const { result, response, closed } = await startFetch();
  response.setHeader('content-encoding', 'gzip');
  response.write('invalid gzip');
  await expect(result).rejects.toMatchObject({ code: 'FETCH_FAILED' });
  await closed;
});

it('includes time waiting for headers in the deadline', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const { result, closed } = await startFetch();
  vi.advanceTimersByTime(20_000);
  await expect(result).rejects.toMatchObject({ code: 'FETCH_FAILED' });
  await closed;
});

it('ends a trickling response at the 20-second deadline', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const { result, response, closed } = await startFetch();
  for (let second = 0; second < 19; second += 1) {
    response.write('.');
    await vi.advanceTimersByTimeAsync(1000);
  }
  expect(response.destroyed).toBe(false);
  response.write('.');
  vi.advanceTimersByTime(1000);
  await expect(result).rejects.toMatchObject({ code: 'FETCH_FAILED' });
  await closed;
});

it('opens a fresh connection for every request rather than reusing a pooled socket', async () => {
  const headers = Promise.withResolvers<IncomingMessage['headers']>();
  const site = createServer((request, response) => {
    headers.resolve(request.headers);
    response.writeHead(200, { 'content-type': 'text/plain' });
    response.end('ok');
  });
  await new Promise<void>((resolve) => site.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => {
    site.close();
    site.closeAllConnections();
  });
  const url = `http://127.0.0.1:${(site.address() as AddressInfo).port}/`;
  expect((await createFetcher({ allowPrivate: true }).text(url)).body).toBe(
    'ok',
  );
  // Node sends `Connection: close` only for a request made without an agent.
  expect((await headers.promise).connection).toBe('close');
});
