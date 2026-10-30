import { useApiClient } from '@nocobase/app-client';
import { useEffect, useState } from 'react';

import type { UploadKind, UploadPolicy } from './types.js';

// The upload policy, read once per session and shared by every upload surface (design §3.1). Saving the policy in
// Settings invalidates this session's copy; other sessions rely on the server, which checks every upload again.

const PATHS: Readonly<Record<UploadKind, string>> = {
  staff: 'uploadPolicy',
  portal: 'portal/uploadPolicy',
};

let cache: Partial<Record<UploadKind, Promise<UploadPolicy>>> = {};
let generation = 0;
const listeners = new Set<() => void>();

/** Forgets the policy read so far; the next upload surface reads it again. */
export function invalidateUploadPolicy(): void {
  cache = {};
  generation += 1;
  for (const listener of listeners) listener();
}

/**
 * The policy, or `undefined` while it loads; `failed` when it could not be read (the surfaces still upload, and the
 * server's checks decide).
 */
export function useUploadPolicy(kind: UploadKind): {
  readonly policy: UploadPolicy | undefined;
  readonly failed: boolean;
} {
  const api = useApiClient();
  const [state, setState] = useState<{
    readonly generation: number;
    readonly policy?: UploadPolicy;
    readonly failed: boolean;
  }>({ generation: -1, failed: false });
  const [current, setCurrent] = useState(generation);

  useEffect(() => {
    const listener = () => setCurrent(generation);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    let live = true;
    const pending =
      cache[kind] ??
      api
        .request<{ data: UploadPolicy }>({ path: PATHS[kind] })
        .then((body) => body.data);
    cache[kind] = pending;
    pending.then(
      (policy) => {
        if (live) setState({ generation: current, policy, failed: false });
      },
      () => {
        // A failed read is not kept: the next surface tries again.
        if (cache[kind] === pending) delete cache[kind];
        if (live) setState({ generation: current, failed: true });
      },
    );
    return () => {
      live = false;
    };
  }, [api, kind, current]);

  return {
    policy: state.policy,
    failed: state.failed && state.generation === current,
  };
}
