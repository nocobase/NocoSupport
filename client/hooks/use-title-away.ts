import { type RefObject, useEffect, useState } from 'react';

/**
 * Whether the `h1` in `head` has gone up under a phone's record bar: its whole box above the scroller's top less the
 * bar's height, in whatever scrolls the page (the layout's `app-scroll`, or the layer a record opened over a list is).
 */
export function useTitleAway(
  head: RefObject<HTMLElement | null>,
  enabled: boolean,
): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (!enabled || typeof IntersectionObserver !== 'function') return;
    const heading = head.current?.querySelector('h1');
    if (!heading) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        const top = entry.rootBounds?.top ?? 0;
        setAway(!entry.isIntersecting && entry.boundingClientRect.top < top);
      },
      { root: scrollerOf(heading), rootMargin: '-40px 0px 0px 0px' },
    );
    observer.observe(heading);
    return () => observer.disconnect();
  }, [head, enabled]);
  return enabled && away;
}

/** The nearest ancestor that scrolls up and down, or null for the window. */
function scrollerOf(element: Element): Element | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if (overflow === 'auto' || overflow === 'scroll') return node;
  }
  return null;
}
