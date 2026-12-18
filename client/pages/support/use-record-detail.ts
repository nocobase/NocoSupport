import { useApiClient } from '@nocobase/app-client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  matchPath,
  useLocation,
  useOutletContext,
  useResolvedPath,
} from 'react-router';
import { statusOf } from './errors.js';
import type { ListOutletContext } from './types.js';

// Both route entries key their content by record id, including when navigating through history.
export function useRecordDetail<T extends { version: number }, D extends T>(
  path: string,
  tabPaths: readonly string[],
) {
  const api = useApiClient();
  const { reload: reloadView, afterDelete } =
    useOutletContext<ListOutletContext>();
  const location = useLocation();
  const pagePath = useResolvedPath('.');
  const [reloadCount, setReloadCount] = useState(0);
  const requestKey = `${path}:${reloadCount}`;
  const [result, setResult] = useState<{
    readonly key: string;
    readonly record?: D;
    readonly error?: unknown;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    const key = `${path}:${reloadCount}`;
    api
      .request<{ data: D }>({
        path,
        signal: controller.signal,
      })
      .then(
        ({ data }) => {
          if (!controller.signal.aborted) setResult({ key, record: data });
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          setResult((old) => ({ key, record: old?.record, error }));
          // Gone: the list behind may still show it (guideline R3, design D14).
          if (statusOf(error) === 404) reloadView();
        },
      );
    return () => controller.abort();
  }, [api, path, reloadCount, reloadView]);

  const loading = result?.key !== requestKey;
  const error = loading ? undefined : result?.error;
  // An inline save answers the record without its abilities; merged over the detail held.
  const [saved, setSaved] = useState<T>();
  const [gone, setGone] = useState(false);
  const notFound = gone || statusOf(error) === 404;
  const loaded = result?.record;
  const record = useMemo<D | undefined>(
    () =>
      loaded
        ? saved && saved.version >= loaded.version
          ? { ...loaded, ...saved }
          : loaded
        : undefined,
    [loaded, saved],
  );

  const reload = useCallback(() => {
    setReloadCount((count) => count + 1);
    reloadView();
  }, [reloadView]);
  const onSaved = useCallback(
    (record: T) => {
      setSaved(record);
      reloadView();
    },
    [reloadView],
  );
  const onNotFound = useCallback(() => {
    setGone(true);
    reloadView();
  }, [reloadView]);

  const isParentEntry =
    matchPath({ path: pagePath.pathname, end: true }, location.pathname) !==
    null;
  const currentTab = tabPaths.find(
    (tab) =>
      matchPath(
        { path: `${pagePath.pathname}/${tab}`, end: false },
        location.pathname,
      ) !== null,
  );

  // Held in state rather than a ref: the tabs receive focusTitle through the outlet context during render.
  const [titleElement, setTitleElement] = useState<HTMLSpanElement | null>(
    null,
  );
  // After the list reloads, so the focus lands on a settled page.
  const focusTitle = useCallback(() => {
    requestAnimationFrame(() => titleElement?.focus());
  }, [titleElement]);

  return {
    record,
    onSaved,
    onNotFound,
    reload,
    reloadView,
    reloadCount,
    focusTitle,
    pagePath,
    currentTab,
    shell: {
      path,
      afterDelete,
      reload,
      error,
      notFound,
      gone,
      isParentEntry,
      currentTab,
      setTitleElement,
      retry: () => setReloadCount((count) => count + 1),
    },
  };
}
