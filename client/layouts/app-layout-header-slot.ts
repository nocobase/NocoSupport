import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';

/**
 * Application change (`.agents/rules/shell.md`, "Page titles in the header"): a top-level page has no heading of its
 * own; the header's breadcrumb names it, and its actions sit at the header's right. Each `PageHeader` claims the
 * header with its route's depth: the deepest claim wins, so a record's page opened over its list takes the header
 * from it (and, keeping its own heading, leaves the header empty), and the list has it back once that page closes.
 */
export interface HeaderSlot {
  /** Where the winning page puts its actions; null until the header has rendered. */
  readonly element: HTMLElement | null;
  /** Beside the breadcrumb, where the winning page puts its title controls. */
  readonly titleElement: HTMLElement | null;
  /** The claim that may use the header now. */
  readonly owner: string | null;
  readonly claim: (id: string, depth: number) => void;
  readonly release: (id: string) => void;
}

export const AppLayoutHeaderSlotContext = createContext<HeaderSlot | null>(
  null,
);

/** The slot for the layout to provide: `element` holds the header's actions, `titleElement` sits after its breadcrumb. */
export function useHeaderSlotState(
  element: HTMLElement | null,
  titleElement: HTMLElement | null,
): HeaderSlot {
  const [claims, setClaims] = useState<
    readonly { readonly id: string; readonly depth: number }[]
  >([]);
  const claim = useCallback((id: string, depth: number) => {
    setClaims((current) => [
      ...current.filter((item) => item.id !== id),
      { id, depth },
    ]);
  }, []);
  const release = useCallback((id: string) => {
    setClaims((current) => current.filter((item) => item.id !== id));
  }, []);
  // The deepest route wins; of two as deep, the later claim.
  const owner = claims.reduce<{ id: string; depth: number } | null>(
    (best, item) => (!best || item.depth >= best.depth ? item : best),
    null,
  );
  return useMemo(
    () => ({ element, titleElement, owner: owner?.id ?? null, claim, release }),
    [element, titleElement, owner?.id, claim, release],
  );
}

export function useHeaderSlot(): HeaderSlot | null {
  return useContext(AppLayoutHeaderSlotContext);
}
