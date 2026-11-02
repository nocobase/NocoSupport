import { type RefObject, useEffect, useRef } from 'react';

import type { TimelineEntry, TimelineState } from './timeline-data.js';

/** The element that scrolls the page: the shell scrolls its content area, not the window. */
function scrollParentOf(element: HTMLElement): HTMLElement | Window {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      node.scrollHeight > node.clientHeight
    )
      return node;
  }
  return window;
}

/** The part of a timeline the older-entries button reads. */
export type OlderTimeline = Pick<
  TimelineState<TimelineEntry, unknown>,
  'entries' | 'hasMore' | 'olderLoading' | 'olderError' | 'loadOlder'
>;

/**
 * Loading older entries keeps the first entry that was visible where it was (I-10); once there are no more, the
 * first entry takes the focus the button had. Returns what the Load earlier entries button calls.
 */
export function useOlderEntries(
  timeline: OlderTimeline,
  listRef: RefObject<HTMLOListElement | null>,
  firstRef: RefObject<HTMLLIElement | null>,
): () => void {
  const { entries, olderLoading, hasMore } = timeline;
  const anchorRef = useRef<{ id: string; top: number } | null>(null);
  useEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor || olderLoading) return;
    anchorRef.current = null;
    const element = listRef.current?.querySelector<HTMLElement>(
      `[data-entry-id="${CSS.escape(anchor.id)}"]`,
    );
    if (!element) return;
    const moved = element.getBoundingClientRect().top - anchor.top;
    if (moved) scrollParentOf(element).scrollBy({ top: moved });
    // The button is gone: focus the first entry without scrolling away from where the reader is.
    if (!hasMore) firstRef.current?.focus({ preventScroll: true });
  }, [entries, olderLoading, hasMore, listRef, firstRef]);
  return () => {
    const first = entries?.[0];
    const element = first
      ? listRef.current?.querySelector<HTMLElement>(
          `[data-entry-id="${CSS.escape(first.id)}"]`,
        )
      : null;
    anchorRef.current =
      first && element
        ? { id: first.id, top: element.getBoundingClientRect().top }
        : null;
    timeline.loadOlder();
  };
}
