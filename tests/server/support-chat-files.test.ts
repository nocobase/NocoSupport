import { expect, it } from 'vitest';

import { readChatFile } from '../../server/providers/support-im/files.js';

it('bounds a chunked attachment even when the sender omits its size', async () => {
  let cancelled = false;
  const response = new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3]));
        controller.enqueue(new Uint8Array([4, 5, 6]));
      },
      cancel() {
        cancelled = true;
      },
    }),
  );
  await expect(readChatFile(response, 5)).rejects.toThrow('FILE_TOO_LARGE');
  expect(cancelled).toBe(true);
});

it('reads an attachment at the boundary and rejects an HTTP refusal', async () => {
  expect(
    Array.from(await readChatFile(new Response(new Uint8Array([1, 2, 3])), 3)),
  ).toEqual([1, 2, 3]);
  await expect(
    readChatFile(new Response('refused', { status: 403 }), 100),
  ).rejects.toThrow('FILE_NOT_FETCHED');
});
