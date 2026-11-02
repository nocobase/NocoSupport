import { useApiClient } from '@nocobase/app-client';
import { useEffect, useState } from 'react';

import type { ListBody } from './types.js';

/** How many of a list there are: its first page of one, for a tab's count; null while unknown or not allowed. */
export function useListTotal(
  path: string | null,
  revision: number,
): number | null {
  const api = useApiClient();
  const [result, setResult] = useState<{
    readonly key: string;
    readonly total: number | null;
  }>();
  const key = `${path ?? ''}:${revision}`;
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api.request<ListBody<unknown>>({ path, signal: controller.signal }).then(
      ({ meta }) => {
        if (!controller.signal.aborted)
          setResult({ key, total: meta.total ?? null });
      },
      () => {
        if (!controller.signal.aborted) setResult({ key, total: null });
      },
    );
    return () => controller.abort();
  }, [api, path, key]);
  return result?.key === key ? result.total : null;
}
