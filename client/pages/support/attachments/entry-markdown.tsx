import { type ReactElement, type ReactNode, useMemo, useState } from 'react';

import { Markdown } from '#components/message-markdown';
import { Button } from '#components/ui/button';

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
          <Button
            type='button'
            variant='ghost'
            aria-label={file.filename}
            className='my-1 inline-block h-auto max-w-full cursor-zoom-in rounded-md border-0 p-0 align-top hover:bg-transparent dark:hover:bg-transparent'
            onClick={() => open(file)}
          >
            <img
              src={file.contentUrl}
              alt={alt ?? file.filename}
              // A thumbnail, whatever its size, so a large image does not make the message long; a click shows it whole.
              className='max-h-48 max-w-full rounded-md border object-contain'
            />
          </Button>
        );
      },
      link: (id: string, children: ReactNode): ReactNode => {
        const file = byId.get(id);
        if (!file) return children;
        return (
          // Among the words of the text: inline at their size and line, wrapping with them and selectable with them.
          <Button
            type='button'
            variant='link'
            className='inline h-auto border-0 p-0 align-baseline text-[length:inherit] leading-[inherit] font-medium whitespace-normal text-foreground select-auto hover:text-primary hover:no-underline'
            onClick={() => (file.inline ? open(file) : void download(file))}
          >
            {children}
          </Button>
        );
      },
    };
  }, [byId, download, openPreview]);
  return (
    <>
      <Markdown attachment={attachment}>{children}</Markdown>
      {previewing.length > 0 ? preview.dialog : null}
    </>
  );
}
