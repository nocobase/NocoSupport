import { describe, expect, it } from 'vitest';

import {
  ChannelError,
  cloudApiChannel,
  GRAPH_BASE,
  isMediaUrl,
  MEDIA_LIMIT,
} from '../../server/cloud-api.js';

// Fetching a received message's media: only from Meta's media hosts, never following a redirect, and read as it
// streams in up to the limit. Meta is played by a fetch that records what it was asked.

interface Call {
  readonly url: string;
  readonly init?: RequestInit;
}

function channel(answer: (url: string) => Response) {
  const calls: Call[] = [];
  const api = cloudApiChannel({
    appSecret: 'secret',
    accessToken: 'token',
    fetch: (url, init) => {
      calls.push({ url, init });
      return Promise.resolve(answer(url));
    },
  });
  return { api, calls };
}

/** A body of `size` bytes in 1 MB chunks, without a content-length. */
function streamed(size: number): Response {
  let left = size;
  return new Response(
    new ReadableStream<Uint8Array>({
      pull(controller) {
        if (left <= 0) {
          controller.close();
          return;
        }
        const chunk = Math.min(left, 1024 * 1024);
        left -= chunk;
        controller.enqueue(new Uint8Array(chunk));
      },
    }),
  );
}

const reasonOf = (promise: Promise<unknown>) =>
  promise.then(
    () => 'resolved',
    (error: unknown) =>
      error instanceof ChannelError ? error.reason : String(error),
  );

describe('which media addresses get the access token', () => {
  it.each([
    'https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1',
    'https://scontent.xx.fbcdn.net/v/t1/1.jpg',
    'https://graph.facebook.com/v25.0/media-1',
    'https://mmg.whatsapp.net/d/f/1.enc',
    'https://LOOKASIDE.FBSBX.COM./x',
  ])('accepts %s', (url) => {
    expect(isMediaUrl(url)).toBe(true);
  });

  it.each([
    'http://lookaside.fbsbx.com/x',
    'https://evil.example/x',
    'https://fbsbx.com.evil.example/x',
    'https://evilfbsbx.com/x',
    'https://user:pass@lookaside.fbsbx.com/x',
    'https://127.0.0.1/x',
    'not a url',
  ])('refuses %s', (url) => {
    expect(isMediaUrl(url)).toBe(false);
  });

  it("accepts the API's own origin when it is not Meta's, such as a proxy's", () => {
    expect(
      isMediaUrl(
        'http://127.0.0.1:9000/file.png',
        'http://127.0.0.1:9000/graph',
      ),
    ).toBe(true);
    expect(
      isMediaUrl(
        'http://127.0.0.1:9001/file.png',
        'http://127.0.0.1:9000/graph',
      ),
    ).toBe(false);
    expect(GRAPH_BASE.startsWith('https://graph.facebook.com/')).toBe(true);
  });
});

describe('downloading a message’s media', () => {
  it('fetches from Meta’s CDN without following redirects', async () => {
    const { api, calls } = channel(
      () =>
        new Response(new Uint8Array([1, 2, 3]), {
          headers: { 'content-type': 'image/png' },
        }),
    );
    const media = await api.media({
      id: 'm-1',
      url: 'https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1',
    });
    expect([...media.data]).toEqual([1, 2, 3]);
    expect(media.mimeType).toBe('image/png');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.init?.redirect).toBe('error');
  });

  it('refuses an address Meta’s description gives outside its hosts, without sending the token there', async () => {
    const { api, calls } = channel((url) =>
      url.startsWith(GRAPH_BASE)
        ? Response.json({
            url: 'https://evil.example/steal',
            mime_type: 'image/png',
          })
        : new Response('stolen'),
    );
    expect(await reasonOf(api.media({ id: 'm-2' }))).toBe('media_host');
    expect(calls.map((call) => call.url)).toEqual([`${GRAPH_BASE}/m-2`]);
  });

  it('asks Meta for the address without following redirects either, as that request carries the token too', async () => {
    const { api, calls } = channel((url) =>
      url.startsWith(GRAPH_BASE)
        ? Response.json({
            url: 'https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=7',
            mime_type: 'image/png',
          })
        : new Response(new Uint8Array([7])),
    );
    const media = await api.media({ id: 'm-7' });
    expect([...media.data]).toEqual([7]);
    expect(calls.map((call) => call.url)).toEqual([
      `${GRAPH_BASE}/m-7`,
      'https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=7',
    ]);
    expect(calls.map((call) => call.init?.redirect)).toEqual([
      'error',
      'error',
    ]);
  });

  it('treats a redirect on the address request as a failure rather than following it', async () => {
    const { api, calls } = channel(() => {
      throw new TypeError('fetch failed: unexpected redirect');
    });
    expect(await reasonOf(api.media({ id: 'm-8' }))).toBe('network');
    expect(calls).toHaveLength(1);
  });

  it('treats a redirect as a failure rather than following it', async () => {
    const { api } = channel(() => {
      throw new TypeError('fetch failed: unexpected redirect');
    });
    expect(
      await reasonOf(
        api.media({ id: 'm-3', url: 'https://lookaside.fbsbx.com/x' }),
      ),
    ).toBe('network');
  });

  it('refuses a file announced larger than the limit before reading it', async () => {
    const { api } = channel(
      () =>
        new Response(streamed(MEDIA_LIMIT + 1), {
          headers: { 'content-length': String(MEDIA_LIMIT + 1) },
        }),
    );
    expect(
      await reasonOf(
        api.media({ id: 'm-4', url: 'https://lookaside.fbsbx.com/x' }),
      ),
    ).toBe('size');
  });

  it('stops reading a file without a length once it passes the limit', async () => {
    let read = 0;
    const { api } = channel(() => {
      const body = streamed(MEDIA_LIMIT * 5);
      const counted = body.body!.pipeThrough(
        new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, controller) {
            read += chunk.byteLength;
            controller.enqueue(chunk);
          },
        }),
      );
      return new Response(counted);
    });
    expect(
      await reasonOf(
        api.media({ id: 'm-5', url: 'https://lookaside.fbsbx.com/x' }),
      ),
    ).toBe('size');
    expect(read).toBeLessThan(MEDIA_LIMIT + 3 * 1024 * 1024);
  });

  it('keeps a file of exactly the limit', async () => {
    const { api } = channel(() => streamed(MEDIA_LIMIT));
    const media = await api.media({
      id: 'm-6',
      url: 'https://lookaside.fbsbx.com/x',
    });
    expect(media.data.byteLength).toBe(MEDIA_LIMIT);
  });
});
