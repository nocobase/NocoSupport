import { useEffect, useRef } from 'react';
import { useLocation, useResolvedPath } from 'react-router';

/** When to look for the row again: the view behind may still be loading it when the page over it closes. */
const ATTEMPTS_MS = [0, 300, 800, 1500, 3000];

/**
 * Focus after a record's page over a view closes (guideline A6): the page's back link is gone with it, so focus
 * returns to the link of the record that was open — a row of a list or tab, a ticket in a contact's drawer, a task
 * in a ticket's card — or to `fallback` (the view's search box or title) when that link is no longer shown.
 * `covered` is true while something is open over the view; a create dialog (`new`) hands focus back to its own
 * trigger. Used by the tickets and the tasks views alike.
 */
export function useFocusOnReturn(
  covered: boolean,
  fallback: () => void,
  /** The segment the open record's id follows, such as `tasks` on a ticket page (`…/:ticketId/tasks/:taskId`). */
  prefix?: string,
): void {
  const location = useLocation();
  const own = useResolvedPath('.').pathname.replace(/\/+$/u, '');
  const openRef = useRef<string | null>(null);
  const fallbackRef = useRef(fallback);
  useEffect(() => {
    fallbackRef.current = fallback;
  }, [fallback]);
  useEffect(() => {
    if (covered) {
      const segments = location.pathname.startsWith(`${own}/`)
        ? location.pathname.slice(own.length + 1).split('/')
        : [];
      const child = prefix
        ? segments[0] === prefix
          ? (segments[1] ?? '')
          : ''
        : (segments[0] ?? '');
      openRef.current = child && child !== 'new' ? child : null;
      return;
    }
    const opened = openRef.current;
    if (!opened) return;
    openRef.current = null;
    let attempt = 0;
    let timer = 0;
    // The record's own link ends with its id; the closing page's links (its dialogs, its back link) go further or
    // elsewhere, so they are never taken for it while that page is still on its way out.
    const pattern = new RegExp(`/${opened}(?:[?#]|$)`, 'u');
    const rowLink = (): HTMLElement | undefined =>
      [...document.querySelectorAll<HTMLAnchorElement>('a[href]')].find(
        (link) => pattern.test(link.getAttribute('href') ?? ''),
      );
    const tryFocus = (): void => {
      const row = rowLink();
      // The view may still be inert under the closing page, which refuses focus: then try again.
      // Later attempts only pick up focus that fell to the page, never take it from where the user moved it.
      if (
        row &&
        document.activeElement !== row &&
        (attempt === 0 ||
          document.activeElement === document.body ||
          // A drawer coming back focuses its first control by itself; the row in it is the better place.
          (attempt <= 2 &&
            row.closest('[role="dialog"]')?.contains(document.activeElement)))
      )
        row.focus();
      attempt += 1;
      const next = ATTEMPTS_MS[attempt];
      if (next !== undefined) {
        // Checked again later as well: focus can still fall to the page when the closing layer leaves.
        timer = window.setTimeout(
          tryFocus,
          next - (ATTEMPTS_MS[attempt - 1] ?? 0),
        );
      } else if (document.activeElement === document.body) {
        fallbackRef.current();
      }
    };
    timer = window.setTimeout(tryFocus, ATTEMPTS_MS[0]);
    return () => window.clearTimeout(timer);
  }, [covered, location.pathname, own, prefix]);
}
