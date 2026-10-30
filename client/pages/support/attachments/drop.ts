import { type ClipboardEvent, type DragEvent, useState } from 'react';

import type { PendingFiles } from './use-pending-files.js';

// Dropping, pasting and the send button's reason, shared by every surface that takes files (attachments design §6).

/** Files dropped or pasted onto a surface: only real files, so dragging or pasting text behaves as before. */
export function filesOf(transfer: DataTransfer | null): File[] {
  return transfer ? [...transfer.files] : [];
}

/** Paste handler for a text box that also takes files (design I-3): a screenshot is attached, text is pasted. */
export function pasteFiles(
  pending: PendingFiles,
): (event: ClipboardEvent<HTMLElement>) => void {
  return (event) => {
    const files = filesOf(event.clipboardData);
    if (files.length === 0) return;
    event.preventDefault();
    pending.add(files);
  };
}

/** Drop handlers for the area around a form or composer (design I-2), with the dragging state they show. */
export function useFileDrop(pending: PendingFiles): {
  readonly dragging: boolean;
  readonly handlers: {
    readonly onDragOver: (event: DragEvent<HTMLElement>) => void;
    readonly onDragLeave: (event: DragEvent<HTMLElement>) => void;
    readonly onDrop: (event: DragEvent<HTMLElement>) => void;
  };
} {
  const [dragging, setDragging] = useState(false);
  return {
    dragging,
    handlers: {
      onDragOver: (event) => {
        if (pending.locked || !event.dataTransfer.types.includes('Files'))
          return;
        event.preventDefault();
        setDragging(true);
      },
      onDragLeave: (event) => {
        if (
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        )
          return;
        setDragging(false);
      },
      onDrop: (event) => {
        setDragging(false);
        const files = filesOf(event.dataTransfer);
        if (files.length === 0) return;
        event.preventDefault();
        pending.add(files);
      },
    },
  };
}

/** The status beside a send button while files hold it back (design §3.2, I7). */
export function sendBlockedReason(
  pending: PendingFiles,
  t: (key: string, options?: Record<string, unknown>) => string,
): string | null {
  if (pending.failed > 0) return t('attachments.fixFailed');
  if (pending.uploading > 0)
    return t('attachments.waiting', { count: pending.uploading });
  return null;
}
