import { type ReactElement, type ReactNode, useState } from 'react';

import { Markdown } from '#components/message-markdown';

import { withMarkdownImages } from './platform-markdown-text.js';

/** An image the platform keeps: a thumbnail that opens it whole there, or its words when it cannot be loaded. */
function RemoteImage({
  src,
  alt,
}: {
  readonly src: string;
  readonly alt: string | undefined;
}): ReactElement {
  const [failed, setFailed] = useState(false);
  if (failed) return <span>{alt}</span>;
  return (
    <a
      href={src}
      target='_blank'
      rel='noreferrer noopener'
      className='my-1 inline-block max-w-full align-top'
    >
      <img
        src={src}
        alt={alt ?? ''}
        loading='lazy'
        referrerPolicy='no-referrer'
        onError={() => setFailed(true)}
        className='max-h-64 max-w-full rounded-md border object-contain'
      />
    </a>
  );
}

const remoteImage = (src: string, alt: string | undefined): ReactNode => (
  <RemoteImage src={src} alt={alt} />
);

/**
 * Text written on the issue's platform (its description, a comment): Markdown with the images that live there shown,
 * whether written as Markdown or as GitHub's `<img>`.
 */
export function PlatformMarkdown({
  children,
}: {
  readonly children: string;
}): ReactElement {
  return (
    <Markdown remoteImage={remoteImage}>
      {withMarkdownImages(children)}
    </Markdown>
  );
}
