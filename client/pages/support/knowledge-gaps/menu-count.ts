import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router';

import { useDataChange } from '#hooks/use-data-changes';

const KNOWLEDGE_GAP_COUNT_KEY = ['support', 'knowledgeGaps', 'count'] as const;

// A gap is noted by an agent's run, which announces nothing: read again every minute, as the other counts are.
const REFRESH_MS = 60_000;

/**
 * The sidebar's count beside Knowledge base: the questions it could not answer that are still open, the Gaps tab's own
 * count. Only to who may read the knowledge base; nothing while the grants load, and a count that failed shows nothing.
 */
export function useKnowledgeGapsBadge(): Readonly<Record<string, number>> {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const access = useCan({
    resource: { type: 'kb', id: 'kb.knowledge' },
    action: 'read.all',
  });
  const query = useQuery({
    queryKey: KNOWLEDGE_GAP_COUNT_KEY,
    queryFn: ({ signal }) =>
      api.request<{ meta?: { total?: number } }>({
        path: 'supportKnowledgeGaps',
        query: { page: 1, pageSize: 1 },
        signal,
      }),
    enabled: access.can,
    retry: false,
    refetchInterval: REFRESH_MS,
    staleTime: 10_000,
  });
  // A gap marked resolved on its page announces itself; one an agent noted meanwhile shows on the next page.
  useDataChange(['knowledgeGaps'], () => {
    void queryClient.invalidateQueries({ queryKey: KNOWLEDGE_GAP_COUNT_KEY });
  });
  const { pathname } = useLocation();
  const shownPathRef = useRef(pathname);
  useEffect(() => {
    if (shownPathRef.current === pathname) return;
    shownPathRef.current = pathname;
    void queryClient.invalidateQueries({ queryKey: KNOWLEDGE_GAP_COUNT_KEY });
  }, [pathname, queryClient]);
  const total = access.can && !query.error ? (query.data?.meta?.total ?? 0) : 0;
  return useMemo(() => ({ knowledge: total }), [total]);
}
