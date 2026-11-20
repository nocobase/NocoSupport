import { useEffect } from 'react';
import { useLocation } from 'react-router';

/**
 * Brings the part of a page its address names (`/settings/connections#tasks`) into view once that part is drawn. The
 * router does not: these pages draw their parts only after reading what the viewer may see, by when the browser has
 * already looked for the fragment and found nothing.
 */
export function useScrollToHash(ready = true): void {
  const { hash } = useLocation();
  useEffect(() => {
    if (!ready || hash.length < 2) return;
    const part = document.getElementById(decodeURIComponent(hash.slice(1)));
    // Not every environment a page is drawn in can scroll.
    part?.scrollIntoView?.();
  }, [ready, hash]);
}
