import { createContext, useContext } from 'react';

/** What the two tabs read from the page: the Refresh's count, and a way to say they are loading. */
export interface AttachmentSettingsContextValue {
  /** Bumped by Refresh: the tab on screen reads its data again, keeping the old on screen (R4). */
  readonly revision: number;
  /** The tab reports whether its data is loading, for the Refresh's spinning icon. */
  readonly reportLoading: (loading: boolean) => void;
}

/**
 * Given to both tabs by the page. A React context rather than the outlet's: Upload rules renders at the page's own URL,
 * not through the outlet.
 */
export const AttachmentSettingsContext =
  createContext<AttachmentSettingsContextValue>({
    revision: 0,
    reportLoading: () => undefined,
  });

export function useAttachmentSettings(): AttachmentSettingsContextValue {
  return useContext(AttachmentSettingsContext);
}
