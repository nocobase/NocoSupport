/**
 * Application change (`.agents/rules/shell.md`, "Back button"): the pages the person has visited in this tab, so the
 * back button beside a page's title can return to the page they actually came from rather than to the record's list.
 *
 * The browser keeps the history but does not say where an earlier entry leads. React Router stores the position of
 * each entry in `history.state.idx`; this records the path of every position as the person moves, in session storage
 * so a reload keeps it. A position whose path was never seen (one recorded before this shipped, or lost with storage
 * that is blocked) stays unknown, and the back button then falls back to the page's parent.
 */

const STORAGE_KEY = 'nocosupport:history-trail';
const OVERLAYS_KEY = 'nocosupport:history-trail-overlays';

let trail: (string | null)[] | null = null;
let overlays: Set<string> | null = null;

function loadOverlays(): Set<string> {
  if (overlays) return overlays;
  try {
    const stored: unknown = JSON.parse(
      sessionStorage.getItem(OVERLAYS_KEY) ?? '[]',
    );
    overlays = new Set(
      Array.isArray(stored)
        ? stored.filter((path): path is string => typeof path === 'string')
        : [],
    );
  } catch {
    overlays = new Set();
  }
  return overlays;
}

/**
 * Says this path shows a dialog or drawer over the page beneath it. Going back never stops on one: it would show the
 * overlay again over a page the person has already left, so it returns to the page that opened it.
 */
export function markOverlayPath(pathname: string): void {
  const known = loadOverlays();
  const path = pathname.replace(/\/+$/u, '') || '/';
  if (known.has(path)) return;
  known.add(path);
  try {
    sessionStorage.setItem(OVERLAYS_KEY, JSON.stringify([...known]));
  } catch {
    // Without storage the paths live as long as the page, as the trail does.
  }
}

export function load(): (string | null)[] {
  if (trail) return trail;
  try {
    const stored: unknown = JSON.parse(
      sessionStorage.getItem(STORAGE_KEY) ?? '[]',
    );
    trail = Array.isArray(stored)
      ? stored.map((entry) => (typeof entry === 'string' ? entry : null))
      : [];
  } catch {
    trail = [];
  }
  return trail;
}

export function save(entries: (string | null)[]): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Without storage the trail lives as long as the page; the back button falls back when it is gone.
  }
}

/** The position of the current entry in this tab's history, as React Router numbers it. */
export function currentHistoryIndex(): number | null {
  const state: unknown = window.history.state;
  if (state && typeof state === 'object' && 'idx' in state) {
    return typeof state.idx === 'number' ? state.idx : null;
  }
  return null;
}

/**
 * How many steps back the nearest entry outside `pagePath` (the page itself, its tabs and its overlays) lies, or null
 * when it is unknown: the page was opened directly, or an earlier entry was never recorded. An overlay of another page
 * is passed over too, for the page it opened on.
 */
export function stepsBackOutOf(pagePath: string): number | null {
  const index = currentHistoryIndex();
  if (index === null) return null;
  const entries = load();
  const base = pagePath.replace(/\/+$/u, '');
  for (let position = index - 1; position >= 0; position -= 1) {
    const path = entries[position];
    if (path === null || path === undefined) return null;
    if (path === base || path.startsWith(`${base}/`)) continue;
    if (!loadOverlays().has(path)) return position - index;
  }
  return null;
}
