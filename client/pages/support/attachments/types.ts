import { createUuid } from '@nocobase/app-client';

// The files of tickets, tasks, approvals and companies as the server answers them (attachments design §2.1), and the
// upload policy every uploader reads. The bytes are at `contentUrl`, served as an attachment to whoever may see the
// record the file belongs to.

export interface AttachedFile {
  readonly id: string;
  readonly filename: string;
  readonly ext: string;
  readonly mimeType: string;
  readonly size: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly contentUrl: string;
  /** The page may preview it; false: download only. */
  readonly inline: boolean;
}

export interface UploadPolicy {
  /** Bytes. */
  readonly maxFileSize: number;
  /** Per entry, per form, per company upload batch. */
  readonly maxFiles: number;
  /** Lower case, no dot. */
  readonly blockedExtensions: readonly string[];
  readonly unattachedRetentionHours: number;
}

/** Who uploads: staff pages, or the customer portal. Both use the `supportFiles` uploads; the policy has two paths. */
export type UploadKind = 'staff' | 'portal';

/** The File Repository exposure every upload goes through (server `FILES_EXPOSURE`). */
export const UPLOADS_RESOURCE = 'supportFiles';

/** Raster images the page shows as thumbnails; never SVG, whatever the policy allows (design §2.1). */
export const THUMBNAIL_TYPES: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
]);

/**
 * An operation key for a write the page sends outside a form's submission controller (a best-effort delete, a
 * company's files): the server takes a millisecond timestamp and a UUID, kept across retries of the same operation.
 */
export function operationKey(): string {
  return `${Date.now()}.${createUuid()}`;
}
