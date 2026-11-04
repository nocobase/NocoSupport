import { createContext, useContext, useEffect } from 'react';

const PageCollapsedSidebarContext = createContext<(collapsed: boolean) => void>(
  () => undefined,
);

export const PageCollapsedSidebarProvider =
  PageCollapsedSidebarContext.Provider;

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
