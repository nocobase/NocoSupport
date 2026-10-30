import { type ReactElement, useMemo, useState } from 'react';

import {
  type AttachmentFile,
  AttachmentList,
} from '#components/attachment-list';
import {
  toAttachmentFile,
  useAttachmentLabels,
  useAttachmentLocale,
} from './format.js';
import { useFileDownload, useFilePreview } from './download.js';
import type { AttachedFile } from './types.js';

/**
 * The files of an entry or a record, read only (design §3.1): images as thumbnails, other files as chips with their
 * size and a download; a click previews them in turn.
 */
export function EntryFiles({
  files,
  className,
}: {
  readonly files: readonly AttachedFile[] | undefined;
  readonly className?: string;
}): ReactElement | null {
  const locale = useAttachmentLocale();
  const labels = useAttachmentLabels();
  const download = useFileDownload();
  const list = useMemo(() => files ?? [], [files]);
  const shown = useMemo(
    () => list.map((file) => toAttachmentFile(file)),
    [list],
  );
  // The list orders images first; the preview steps through them in that order.
  const ordered = useMemo(() => {
    const byId = new Map(list.map((file) => [file.id, file]));
    return (previewed: readonly AttachmentFile[]) =>
      previewed.flatMap((item) => {
        const file = byId.get(item.id);
        return file ? [file] : [];
      });
  }, [list]);
  const [previewing, setPreviewing] = useState<readonly AttachedFile[]>([]);
  const preview = useFilePreview(previewing);
  if (list.length === 0) return null;
  return (
    <>
      <AttachmentList
        files={shown}
        locale={locale}
        labels={labels}
        className={className}
        onPreview={(previewed, index) => {
          setPreviewing(ordered(previewed));
          preview.open(index);
        }}
        onDownload={(file) =>
          download({ filename: file.name, contentUrl: file.downloadUrl })
        }
      />
      {preview.dialog}
    </>
  );
}
