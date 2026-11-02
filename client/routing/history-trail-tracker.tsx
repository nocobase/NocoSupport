import { useEffect, type ReactElement } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';

import { currentHistoryIndex, load, save } from './history-trail.js';

/**
 * Records every position the person reaches (`.agents/rules/shell.md`, "Back button"). Mounted once, beside the
 * application's routes; `history-trail.ts` holds what it records.
 */
export function HistoryTrail(): ReactElement | null {
  const location = useLocation();
  const navigationType = useNavigationType();

  useEffect(() => {
    const index = currentHistoryIndex();
    if (index === null) return;
    const entries = load();
    // A new entry drops the positions ahead of it: the browser has discarded them too.
    if (navigationType === NavigationType.Push) entries.length = index;
    while (entries.length < index) entries.push(null);
    entries[index] = location.pathname.replace(/\/+$/u, '') || '/';
    save(entries);
  }, [location.pathname, navigationType]);

  return null;
}
