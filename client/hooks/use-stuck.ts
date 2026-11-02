import { type RefObject, useEffect, useRef, useState } from 'react';

/**
 * Whether a `position: sticky` element is pinned at the top of the page's scrolling area: the layout's `app-scroll`,
 * else the nearest ancestor that scrolls vertically. A list's title row uses it to take the page's ground only once
 * the rows start passing under it.
 */
export function useStuck<T extends HTMLElement>(): [
  RefObject<T | null>,
  boolean,
] {
  const ref = useRef<T>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const element = ref.current;
    let scroller: HTMLElement | null =
      element?.closest<HTMLElement>('.app-scroll') ?? null;
    if (!scroller) {
      scroller = element?.parentElement ?? null;
      while (
        scroller &&
        !/auto|scroll/u.test(getComputedStyle(scroller).overflowY)
      )
        scroller = scroller.parentElement;
    }
    if (!element || !scroller) return;
    const area = scroller;
    const update = (): void =>
      setStuck(
        area.scrollTop > 0 &&
          element.getBoundingClientRect().top <=
            area.getBoundingClientRect().top + 0.5,
      );
    update();
    area.addEventListener('scroll', update, { passive: true });
    return () => area.removeEventListener('scroll', update);
  }, []);
  return [ref, stuck];
}
