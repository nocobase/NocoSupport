import { createContext, useContext, useEffect } from 'react';

const PageCollapsedSidebarContext = createContext<(collapsed: boolean) => void>(
  () => undefined,
);

export const PageCollapsedSidebarProvider =
  PageCollapsedSidebarContext.Provider;

// A ticket's page, wherever it is opened from: its id comes after `tickets/` or a view of them.
const TICKET_PAGE =
  /(?:^|\/)(?:my-)?tickets\/(?:[^/]+\/)?[0-9a-f-]{36}(?:\/|$)/u;

/**
 * Whether the page at `pathname` starts the sidebar collapsed, for its first paint: on a reload the page's code loads
 * last, and the sidebar would stand open until it mounts and calls `useCollapsedSidebarOnPage`.
 */
export function startsWithCollapsedSidebar(pathname: string): boolean {
  return TICKET_PAGE.test(pathname);
}

/**
 * Starts the sidebar collapsed while the calling page is open, for a page that needs the width (application addition):
 * the person's saved preference is untouched and applies again on leaving. Opening the sidebar on the page holds until
 * then. Nothing in the template could express this, as the preference is the sidebar's only state.
 */
export function useCollapsedSidebarOnPage(): void {
  const setPageCollapsed = useContext(PageCollapsedSidebarContext);
  useEffect(() => {
    setPageCollapsed(true);
    return () => setPageCollapsed(false);
  }, [setPageCollapsed]);
}
