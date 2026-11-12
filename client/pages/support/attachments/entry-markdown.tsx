import { type ReactElement, type ReactNode, useMemo, useState } from 'react';

import { Markdown } from '#components/markdown';

import { useFileDownload, useFilePreview } from './download.js';
import { attachmentIdOf } from './inline-files.js';
import { type AttachedFile, THUMBNAIL_TYPES } from './types.js';

/**
 * A record's text with the files written into it (`inline-files.ts`): an image shown where it stands, opening the preview,
 * and any other file as a link that previews or downloads it. Only the record's own `files` are found: anything else
 * shows its name alone.
 */
export function EntryMarkdown({
  children,
  files,
}: {
  readonly children: string;
  readonly files: readonly AttachedFile[] | undefined;
}): ReactElement {
  const download = useFileDownload();
  const byId = useMemo(
    () => new Map((files ?? []).map((file) => [file.id, file])),
    [files],
  );
  const [previewing, setPreviewing] = useState<readonly AttachedFile[]>([]);
  const preview = useFilePreview(previewing);
  const { open: openPreview } = preview;
  // Stable while the files are: new ones would draw every image anew.
  const attachment = useMemo(() => {
    const open = (file: AttachedFile): void => {
      setPreviewing([file]);
      openPreview(0);
    };
    return {
      urlOf: attachmentIdOf,
      image: (id: string, alt: string | undefined): ReactNode => {
        const file = byId.get(id);
        if (!file || !THUMBNAIL_TYPES.has(file.mimeType)) return alt;
        return (
          <button
            type='button'
            aria-label={file.filename}
            className='my-1 inline-block max-w-full cursor-zoom-in rounded-md align-top outline-none focus-visible:ring-3 focus-visible:ring-ring/50'
            onClick={() => open(file)}
          >
            <img
              src={file.contentUrl}
              alt={alt ?? file.filename}
              // A thumbnail, whatever its size, so a large image does not make the message long; a click shows it whole.
              className='max-h-48 max-w-full rounded-md border object-contain'
            />
          </button>
        );
      },
      link: (id: string, children: ReactNode): ReactNode => {
        const file = byId.get(id);
        if (!file) return children;
        return (
          <button
            type='button'
            className='font-medium text-foreground underline underline-offset-4'
            onClick={() => (file.inline ? open(file) : void download(file))}
          >
            {children}
          </button>
        );
      },
    };
  }, [byId, download, openPreview]);
  return (
    <>
      {/* A long log line wraps in a message's code block rather than scrolling the bubble sideways; an article keeps its
          code on its lines. */}
      <Markdown
        attachment={attachment}
        className='[&_pre]:whitespace-pre-wrap [&_pre]:[overflow-wrap:anywhere]'
      >
        {children}
      </Markdown>
      {previewing.length > 0 ? preview.dialog : null}
    </>
  );
}
