import type { useApiClient } from '@nocobase/app-client';
import { expect, it, vi } from 'vitest';

import { sharedFirstRead } from '../../client/hooks/shared-read.js';

type ApiClient = ReturnType<typeof useApiClient>;

/** A client whose answers are released by hand, recording each request's signal. */
function client() {
  const sent: {
    path: string;
    signal: AbortSignal;
    answer: (value: unknown) => void;
  }[] = [];
  const request = vi.fn(
    ({ path, signal }: { path: string; signal: AbortSignal }) =>
      new Promise((resolve) => sent.push({ path, signal, answer: resolve })),
  );
  return { api: { request } as unknown as ApiClient, request, sent };
}

it('sends one request for the identical first reads under way, and a new one once it has answered', async () => {
  const { api, request, sent } = client();
  const first = sharedFirstRead(
    api,
    'tickets/t-1/agentInsights',
    new AbortController().signal,
  );
  const second = sharedFirstRead(
    api,
    'tickets/t-1/agentInsights',
    new AbortController().signal,
  );
  const other = sharedFirstRead(
    api,
    'tickets/t-2/agentInsights',
    new AbortController().signal,
  );
  expect(request).toHaveBeenCalledTimes(2);
  sent[0]!.answer({ data: 1 });
  sent[1]!.answer({ data: 2 });
  await expect(first).resolves.toEqual({ data: 1 });
  await expect(second).resolves.toEqual({ data: 1 });
  await expect(other).resolves.toEqual({ data: 2 });
  // Answered: a later read asks again rather than taking the earlier answer.
  void sharedFirstRead(
    api,
    'tickets/t-1/agentInsights',
    new AbortController().signal,
  );
  expect(request).toHaveBeenCalledTimes(3);
});

it('cancels the request only when every read sharing it has been cancelled', () => {
  const { api, sent } = client();
  const one = new AbortController();
  const two = new AbortController();
  void sharedFirstRead(api, 'ticketOptions', one.signal);
  void sharedFirstRead(api, 'ticketOptions', two.signal);
  one.abort();
  expect(sent[0]!.signal.aborted).toBe(false);
  two.abort();
  expect(sent[0]!.signal.aborted).toBe(true);
  // Cancelled: the next read is a request of its own.
  void sharedFirstRead(api, 'ticketOptions', new AbortController().signal);
  expect(sent).toHaveLength(2);
});
