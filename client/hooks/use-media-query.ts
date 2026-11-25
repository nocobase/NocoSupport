import { useSyncExternalStore } from 'react';

/**
 * Whether the window matches a media query, following it as the window changes. False where the browser cannot say,
 * as in tests, so a page there renders as on a wide screen without its width-only parts.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== 'function') return () => undefined;
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () =>
      typeof window.matchMedia === 'function' &&
      window.matchMedia(query).matches,
    () => false,
  );
}
