import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { useMemo } from 'react';

import type {
  AttachmentFile,
  AttachmentLabels,
} from '#components/attachment-list';

import { type AttachedFile, THUMBNAIL_TYPES } from './types.js';

/** A size as people read it: "20 MB", "1.2 MB", "300 KB". */
export function formatSize(size: number, locale?: string): string {
  const units = ['B', 'KB', 'MB', 'GB'] as const;
  let value = size;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const number = new Intl.NumberFormat(locale, {
    maximumFractionDigits: unit === 0 ? 0 : 1,
  }).format(value);
  return `${number} ${units[unit] ?? 'B'}`;
}

/** The extension a browser file has, lower case, without the dot. */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

/** A file as the UI Library's attachment list takes it; only safe raster images become thumbnails (design §2.1). */
export function toAttachmentFile(
  file: AttachedFile,
  canRemove = false,
): AttachmentFile {
  return {
    id: file.id,
    name: file.filename,
    size: file.size,
    url: file.contentUrl,
    downloadUrl: file.contentUrl,
    image: file.inline && THUMBNAIL_TYPES.has(file.mimeType.toLowerCase()),
    canRemove,
  };
}

/** The attachment list's words in the current language (its `{name}` placeholders are filled by the component). */
export function useAttachmentLabels(
  overrides: Partial<AttachmentLabels> = {},
): AttachmentLabels {
  const { t } = useTranslation();
  const key = JSON.stringify(overrides);
  return useMemo(
    () => ({
      title: t('attachments.labels.title'),
      images: t('attachments.labels.images'),
      files: t('attachments.labels.files'),
      pending: t('attachments.labels.pending'),
      upload: t('attachments.labels.upload'),
      preview: t('attachments.labels.preview'),
      download: t('attachments.labels.download'),
      remove: t('attachments.labels.remove'),
      uploading: t('attachments.labels.uploading'),
      removeTitle: t('attachments.company.removeTitle'),
      removeDescription: t('attachments.company.removeDescription'),
      removeConfirm: t('attachments.company.removeConfirm'),
      cancel: t('attachments.labels.cancel'),
      previous: t('attachments.labels.previous'),
      next: t('attachments.labels.next'),
      retry: t('attachments.labels.retry'),
      removing: t('attachments.company.removing'),
      removeFailed: t('attachments.company.removeFailed'),
      ...(JSON.parse(key) as Partial<AttachmentLabels>),
    }),
    [t, key],
  );
}

/** The current language, for sizes and numbers. */
export function useAttachmentLocale(): string {
  return useLocale().locale;
}
