import { useApprovalApi } from '@nocobase/app-plugin-approvals/client';
import { useCallback, useEffect, useRef } from 'react';

import type { AttachedFile } from '../attachments/types.js';
import { extensionOf } from '../attachments/format.js';
import { THUMBNAIL_TYPES } from '../attachments/types.js';
import { SUPPORT_APPROVAL_KEY } from './types.js';

/**
 * Uploads an approval's file to the approvals plugin, for a new approval or the one named. The plugin serves a file only
 * once its document holds it, so until then the form shows the local copy; it clears an upload no document took.
 */
export function useApprovalFiles(
  documentId?: string,
): (file: File) => Promise<AttachedFile> {
  const approvals = useApprovalApi();
  const localRef = useRef<string[]>([]);
  useEffect(() => {
    const local = localRef.current;
    return () => {
      for (const url of local) URL.revokeObjectURL(url);
    };
  }, []);
  return useCallback(
    async (file) => {
      const saved = await approvals.uploadAttachment(
        file,
        documentId ? { documentId } : { approvalKey: SUPPORT_APPROVAL_KEY },
      );
      const contentUrl = URL.createObjectURL(file);
      localRef.current.push(contentUrl);
      const now = new Date().toISOString();
      return {
        id: saved.fileId,
        filename: saved.filename,
        ext: extensionOf(saved.filename),
        mimeType: saved.mimeType,
        size: Number(saved.size),
        createdAt: now,
        updatedAt: now,
        contentUrl,
        inline: THUMBNAIL_TYPES.has(saved.mimeType),
      };
    },
    [approvals, documentId],
  );
}
