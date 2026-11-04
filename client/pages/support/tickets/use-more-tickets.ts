import { useApiClient } from '@nocobase/app-client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { ListBody } from '../types.js';
import type { QueueMore, TicketSummary } from './types.js';

const NO_PAGES: readonly (readonly TicketSummary[])[] = [];

function pagePath(query: string, page: number, pageSize: number): string {
  const params = new URLSearchParams(query);
  params.set('page', String(page));
  params.set('pageSize', String(pageSize));
  return `tickets?${params}`;
}

/**
 * The tickets after the list's page, read as the queue beside a ticket scrolls down to them. The list's table keeps
 * paging; these go when `query` changes, null while nothing lists them, and are read again whenever the list is, so a
 * row far down the queue is as current as the first.
 */
export function useMoreTickets({
  query,
  rows,
  page,
  pageSize,
  total,
  revision,
}: {
  /** The list's request without its page, or null while no ticket is open beside the list. */
  readonly query: string | null;
  /** The list's own page. */
  readonly rows: readonly TicketSummary[] | undefined;
  readonly page: number;
  readonly pageSize: number;
  readonly total: number | undefined;
  readonly revision: number;
}): { readonly rows: typeof rows; readonly more: QueueMore } {
  const api = useApiClient();
  const [later, setLater] = useState<{
    readonly query: string | null;
    readonly pages: readonly (readonly TicketSummary[])[];
  }>({ query, pages: [] });
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  if (later.query !== query) {
    setLater({ query, pages: [] });
    setLoading(false);
    setFailed(false);
  }
  const pages = later.query === query ? later.pages : NO_PAGES;

  const controllerRef = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => controllerRef.current?.abort(), [query]);

  const nextPage = page + pages.length + 1;
  const load = useCallback(() => {
    if (query === null) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    setFailed(false);
    void api
      .request<ListBody<TicketSummary>>({
        path: pagePath(query, nextPage, pageSize),
        signal: controller.signal,
      })
      .then(
        (body) => {
          if (controller.signal.aborted) return;
          setLater((old) =>
            old.query === query
              ? { query, pages: [...old.pages, body.data] }
              : old,
          );
          setLoading(false);
        },
        () => {
          if (controller.signal.aborted) return;
          setFailed(true);
          setLoading(false);
        },
      );
  }, [api, query, nextPage, pageSize]);

  // Whenever the list reads again. A read that fails leaves the rows it had, as the list's own does.
  const held = pages.length;
  const heldRef = useRef(held);
  useEffect(() => {
    heldRef.current = held;
  });
  useEffect(() => {
    const count = heldRef.current;
    if (query === null || count === 0) return;
    const controller = new AbortController();
    void Promise.all(
      Array.from({ length: count }, (_, index) =>
        api.request<ListBody<TicketSummary>>({
          path: pagePath(query, page + index + 1, pageSize),
          signal: controller.signal,
        }),
      ),
    ).then(
      (bodies) => {
        if (controller.signal.aborted) return;
        setLater((old) =>
          old.query === query && old.pages.length === count
            ? { query, pages: bodies.map((body) => body.data) }
            : old,
        );
      },
      () => undefined,
    );
    return () => controller.abort();
  }, [api, query, page, pageSize, revision]);

  const merged = useMemo(() => {
    if (!rows || pages.length === 0) return rows;
    // A ticket that moved up a page while the queue was read shows once, where it now is.
    const seen = new Set(rows.map((row) => row.id));
    const all = [...rows];
    for (const row of pages.flat()) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      all.push(row);
    }
    return all;
  }, [rows, pages]);

  return {
    rows: merged,
    more: {
      hasMore: total !== undefined && (nextPage - 1) * pageSize < total,
      loading,
      failed,
      load,
    },
  };
}
