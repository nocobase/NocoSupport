import type { useApiClient } from '@nocobase/app-client';

type ApiClient = ReturnType<typeof useApiClient>;

interface Read {
  readonly answer: Promise<unknown>;
  readonly controller: AbortController;
  readers: number;
}

/** First reads under way, by client and path. */
const underWay = new WeakMap<ApiClient, Map<string, Read>>();

/**
 * A view's first read of `path`, shared with the identical first reads other views start while it is under way: views
 * of one page that open together and read the same thing (a ticket's agent insights or translations) send one request
 * between them. Only while it is under way: a later read, and every read again after a change, is a request of its
 * own, so none answers with data older than it asked for. The request is cancelled once every view sharing it has
 * cancelled its own.
 */
export function sharedFirstRead<T>(
  api: ApiClient,
  path: string,
  signal: AbortSignal,
): Promise<T> {
  let reads = underWay.get(api);
  if (!reads) {
    reads = new Map();
    underWay.set(api, reads);
  }
  const shared = reads;
  let read = shared.get(path);
  if (!read) {
    const controller = new AbortController();
    const answer = api.request<T>({ path, signal: controller.signal });
    const started: Read = { answer, controller, readers: 0 };
    const finished = () => {
      if (shared.get(path) === started) shared.delete(path);
    };
    answer.then(finished, finished);
    shared.set(path, started);
    read = started;
  }
  const joined = read;
  joined.readers += 1;
  signal.addEventListener(
    'abort',
    () => {
      joined.readers -= 1;
      if (joined.readers > 0) return;
      if (shared.get(path) === joined) shared.delete(path);
      joined.controller.abort();
    },
    { once: true },
  );
  return joined.answer as Promise<T>;
}
