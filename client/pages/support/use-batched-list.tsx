import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useCallback, useState } from 'react';

import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

/** How many rows a short list on a record's page shows at first, and how many more each press brings. */
const BATCH = 5;

/**
 * A short list on a record's page, read a batch at a time. What is shown is asked for whole each time, so a reload after
 * a change keeps every row in view and the same, with nothing to merge or repeat.
 */
export function useBatchedList<T>(
  path: string,
  options: { readonly active?: boolean } = {},
) {
  const [shown, setShown] = useState({ path, limit: BATCH });
  // Another record's list starts over.
  const limit = shown.path === path ? shown.limit : BATCH;
  const request = useListData<{
    readonly data: T[];
    readonly meta?: { readonly total: number };
  }>(`${path}?limit=${limit}`, { ...options, keepPreviousData: true });
  const rows = request.data?.data;
  const total = request.data?.meta?.total ?? rows?.length ?? 0;
  return {
    rows,
    error: request.error,
    loading: request.loading,
    reload: request.reload,
    /** The rows not read yet. */
    remaining: Math.max(0, total - (rows?.length ?? 0)),
    loadMore: useCallback(
      () => setShown({ path, limit: limit + BATCH }),
      [path, limit],
    ),
  };
}

/** Under such a list while it has more; while they come it says so, and pressing again does nothing. */
export function LoadMoreRows({
  remaining,
  loading,
  onLoad,
}: {
  readonly remaining: number;
  readonly loading: boolean;
  readonly onLoad: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  if (remaining <= 0) return null;
  return (
    <Button
      type='button'
      variant='ghost'
      size='xs'
      // The words, not the button around them, line up with the rows above.
      className='-ml-2 self-start text-muted-foreground'
      aria-disabled={loading || undefined}
      onClick={() => {
        if (!loading) onLoad();
      }}
    >
      {loading ? <Spinner data-icon='inline-start' /> : null}
      {t('support.loadMore', { count: remaining })}
    </Button>
  );
}
