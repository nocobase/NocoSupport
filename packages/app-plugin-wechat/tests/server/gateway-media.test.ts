import { afterEach, expect, it, vi } from 'vitest';

import { MEDIA_LIMIT, WechatGateway } from '../../server/gateway.js';

afterEach(() => vi.unstubAllGlobals());

/** Answers a sign-in, then a file of so many mebibytes, counting what of it was read. */
function serving(mebibytes: number) {
  const read = { chunks: 0, cancelled: false };
  vi.stubGlobal('fetch', async (url: string) =>
    url.includes('/gettoken')
      ? Response.json({ errcode: 0, access_token: 'token', expires_in: 7200 })
      : new Response(
          new ReadableStream<Uint8Array>({
            pull(controller) {
              if (read.chunks === mebibytes) return controller.close();
              read.chunks += 1;
              controller.enqueue(new Uint8Array(1024 * 1024));
            },
            cancel() {
              read.cancelled = true;
            },
          }),
          { headers: { 'content-type': 'image/png' } },
        ),
  );
  return read;
}
const gateway = () => new WechatGateway({ corpId: 'c', appSecret: 's' });

it('reads a file up to the most an attachment may be', async () => {
  serving(MEDIA_LIMIT / 1024 / 1024);
  const media = await gateway().media('m1');
  expect(media.data.byteLength).toBe(MEDIA_LIMIT);
});

it('gives up on a larger one instead of reading it into memory, for good', async () => {
  const read = serving(500);
  await expect(gateway().media('m1')).rejects.toMatchObject({
    code: 'MEDIA_TOO_LARGE',
    transient: false,
  });
  expect(read.cancelled).toBe(true);
  expect(read.chunks).toBeLessThan(30);
});
