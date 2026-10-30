import { type RefObject, useCallback, useRef, useState } from 'react';

export interface DiscardGuard {
  /** For `RouteDialog`'s `beforeClose`: asks first while the form holds unsaved input (guideline T3.9). */
  readonly beforeClose: () => boolean | Promise<boolean>;
  readonly dialog: {
    readonly open: boolean;
    readonly onAnswer: (discard: boolean) => void;
  };
}

/**
 * Closing a dialog whose form holds input asks first. `canClose` refuses outright (a submission in progress);
 * `dirtyRef` says whether there is anything to lose.
 */
export function useDiscardGuard(
  canClose: () => boolean,
  dirtyRef: RefObject<boolean>,
): DiscardGuard {
  const [open, setOpen] = useState(false);
  const resolveRef = useRef<((discard: boolean) => void) | null>(null);
  const beforeClose = useCallback((): boolean | Promise<boolean> => {
    if (!canClose()) return false;
    if (!dirtyRef.current) return true;
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
    });
  }, [canClose, dirtyRef]);
  const onAnswer = useCallback((discard: boolean) => {
    setOpen(false);
    resolveRef.current?.(discard);
    resolveRef.current = null;
  }, []);
  return { beforeClose, dialog: { open, onAnswer } };
}
