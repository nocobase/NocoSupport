import { useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  Suspense,
  type ReactElement,
  useCallback,
  useMemo,
  useState,
} from 'react';

import type { FileRecord } from '#extensions/nocobase-file-component-ui/index';

import { FilePreviewDialog } from './lazy-file-preview.js';
import type { AttachedFile } from './types.js';

/**
 * Saves a file under its name through the session (design I-10): fetched first, so a refusal (403, 404, an ended
 * session) becomes a toast in words instead of an error page or a broken download.
 */
export function useFileDownload(): (file: {
  readonly filename: string;
  readonly contentUrl: string;
}) => Promise<void> {
  const { t } = useTranslation();
  const toaster = useToaster();
  const { refresh } = useAuthentication();
  return useCallback(
    async (file) => {
      let response: Response;
      try {
        response = await fetch(file.contentUrl, { credentials: 'same-origin' });
      } catch {
        toaster.show({
          type: 'error',
          title: t('attachments.downloadFailed', { name: file.filename }),
        });
        return;
      }
      if (!response.ok) {
        if (response.status === 401)
          toaster.show({
            type: 'error',
            title: t('status.sessionExpired'),
            action: {
              label: t('actions.signInAgain'),
              onClick: () => void refresh(),
            },
          });
        else
          toaster.show({
            type: 'error',
            title:
              response.status === 404
                ? t('attachments.downloadGone', { name: file.filename })
                : response.status === 403
                  ? t('attachments.downloadDenied', { name: file.filename })
                  : t('attachments.downloadFailed', { name: file.filename }),
          });
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = file.filename;
      link.rel = 'noopener';
      link.click();
      // Revoked once the browser has taken the download.
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    },
    [refresh, t, toaster],
  );
}

/** A file as the file UI's preview takes it. */
function toFileRecord(file: AttachedFile): FileRecord {
  return {
    id: file.id,
    disk: '',
    key: '',
    filename: file.filename,
    ext: file.ext,
    mimeType: file.mimeType,
    size: file.size,
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
    contentUrl: file.contentUrl,
  };
}

/** The preview over a set of files, opened at one of them (design I-8). */
export function useFilePreview(files: readonly AttachedFile[]): {
  readonly open: (index: number) => void;
  readonly dialog: ReactElement;
} {
  const download = useFileDownload();
  const [index, setIndex] = useState<number | null>(null);
  const records = useMemo(() => files.map(toFileRecord), [files]);
  return {
    open: setIndex,
    dialog: (
      <Suspense fallback={null}>
        {index !== null ? (
          <FilePreviewDialog
            files={records}
            initialIndex={index}
            open
            onOpenChange={(open) => {
              if (!open) setIndex(null);
            }}
            onDownload={(record) =>
              download({
                filename: record.filename,
                contentUrl: record.contentUrl ?? '',
              })
            }
          />
        ) : null}
      </Suspense>
    ),
  };
}
