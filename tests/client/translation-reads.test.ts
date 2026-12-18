import type { useApiClient } from '@nocobase/app-client';
import { expect, it, vi } from 'vitest';

import { createTranslationReads } from '../../client/pages/support/tickets/detail/translation-reads.js';

type ApiClient = ReturnType<typeof useApiClient>;

/** A client whose answers are released (or refused) by hand, recording each request's signal. */
function client() {
  const sent: {
    path: string;
    signal: AbortSignal;
    answer: (value: unknown) => void;
    refuse: (error: unknown) => void;
  }[] = [];
  const request = vi.fn(
    ({ path, signal }: { path: string; signal: AbortSignal }) =>
      new Promise((answer, refuse) =>
        sent.push({ path, signal, answer, refuse }),
      ),
  );
  return { api: { request } as unknown as ApiClient, request, sent };
}

const open = () => new AbortController().signal;

it('gives a first read the newest read there is, under way or answered, whichever part reads first', async () => {
  const { api, request, sent } = client();
  const reads = createTranslationReads(api, 't-1');
  // The reply box reads with the ticket, before the timeline arrives.
  const box = reads.read({ first: true }, open());
  expect(request).toHaveBeenCalledTimes(1);
  expect(sent[0]!.path).toBe('tickets/t-1/translations');
  // The title and the timeline read with the timeline, while it is under way: they join it.
  const entries = [{ id: 'e-1' }];
  const title = reads.read({ first: true, revision: entries }, open());
  sent[0]!.answer({ data: 'first' });
  await expect(box).resolves.toEqual({ data: 'first' });
  await expect(title).resolves.toEqual({ data: 'first' });
  // The timeline reads once it is answered: it takes that answer too.
  await expect(
    reads.read({ first: true, revision: entries }, open()),
  ).resolves.toEqual({ data: 'first' });
  expect(request).toHaveBeenCalledTimes(1);
});

it('reads again for a change once between the parts, and an answer from before it gives way to the newer one', async () => {
  const { api, request, sent } = client();
  const reads = createTranslationReads(api, 't-1');
  const before = [{ id: 'e-1' }];
  const old = reads.read({ first: true, revision: before }, open());
  // A reply moves the timeline while the first read is under way: the title and the timeline read again, once.
  const after = [{ id: 'e-1' }, { id: 'e-2' }];
  const title = reads.read({ first: false, revision: after }, open());
  const timeline = reads.read({ first: false, revision: after }, open());
  expect(request).toHaveBeenCalledTimes(2);
  sent[1]!.answer({ data: 'after the reply' });
  await expect(title).resolves.toEqual({ data: 'after the reply' });
  await expect(timeline).resolves.toEqual({ data: 'after the reply' });
  // The read from before the reply answers at last: whoever waited for it gets the newer answer.
  sent[0]!.answer({ data: 'before the reply' });
  await expect(old).resolves.toEqual({ data: 'after the reply' });
  // A poll or a translation asked for joins nothing under way: it is a request of its own.
  void reads.read({ first: false, revision: {} }, open());
  void reads.read({ first: false, revision: {} }, open());
  expect(request).toHaveBeenCalledTimes(4);
});

it('reads again after a failed read, and cancels a read nobody waits for', async () => {
  const { api, request, sent } = client();
  const reads = createTranslationReads(api, 't-1');
  const failed = reads.read({ first: true }, open());
  sent[0]!.refuse(new Error('500'));
  await expect(failed).rejects.toThrow('500');
  // A part opening after the failure reads again rather than taking the failure.
  const one = new AbortController();
  const two = new AbortController();
  void reads.read({ first: true }, one.signal).catch(() => undefined);
  void reads.read({ first: true }, two.signal).catch(() => undefined);
  expect(request).toHaveBeenCalledTimes(2);
  one.abort();
  expect(sent[1]!.signal.aborted).toBe(false);
  two.abort();
  expect(sent[1]!.signal.aborted).toBe(true);
  // Cancelled, it is not joined: the next first read is a request of its own.
  void reads.read({ first: true }, open());
  expect(request).toHaveBeenCalledTimes(3);
});

it('leaves every read from before a rename behind, and hands a late one the newer answer', async () => {
  const { api, request, sent } = client();
  const reads = createTranslationReads(api, 't-1');
  reads.retitle('Console shows a blank page');
  // The reply box reads before the timeline arrives; the title has not changed: a part opening now takes that read.
  const box = reads.read({ first: true }, open());
  sent[0]!.answer({ data: 'old title' });
  await expect(box).resolves.toEqual({ data: 'old title' });
  reads.retitle('Console shows a blank page');
  await expect(reads.read({ first: true }, open())).resolves.toEqual({
    data: 'old title',
  });
  expect(request).toHaveBeenCalledTimes(1);
  // Renamed: the title's and the timeline's first reads are one new request, not the answer from before.
  reads.retitle('Console blank after login');
  const entries = [{ id: 'e-1' }];
  const title = reads.read({ first: true, revision: entries }, open());
  const timeline = reads.read({ first: true, revision: entries }, open());
  expect(request).toHaveBeenCalledTimes(2);
  sent[1]!.answer({ data: 'renamed' });
  await expect(title).resolves.toEqual({ data: 'renamed' });
  await expect(timeline).resolves.toEqual({ data: 'renamed' });
});

it('hands a read under way at a rename the answer read after it', async () => {
  const { api, request, sent } = client();
  const reads = createTranslationReads(api, 't-1');
  reads.retitle('Before');
  const old = reads.read({ first: true }, open());
  reads.retitle('After');
  const renamed = reads.read({ first: true }, open());
  expect(request).toHaveBeenCalledTimes(2);
  sent[1]!.answer({ data: 'after' });
  await expect(renamed).resolves.toEqual({ data: 'after' });
  // The read from before the rename answers late: whoever waited for it gets the newer answer.
  sent[0]!.answer({ data: 'before' });
  await expect(old).resolves.toEqual({ data: 'after' });
});
