import { type ReactElement, type ReactNode, useMemo } from 'react';
import ReactMarkdown, {
  type Components,
  defaultUrlTransform,
} from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { cn } from 'cn';

// Markdown written by people (ticket descriptions and timeline entries): GitHub-flavoured, raw HTML ignored
// (react-markdown never renders it without a rehype plugin), every element styled with the theme's tokens.
/** A mention link, `[@Name](mention://user/<id>)` as the rich text editor writes it (`rich-text-markdown.ts`). */
const isMention = (href: string | undefined): boolean =>
  href?.startsWith('mention://') === true;

const components: Components = {
  // A mention reads as the name in the primary colour, as a chat app marks an @; it opens nothing.
  a: ({ node: _node, ...props }) =>
    isMention(props.href) ? (
      <span className='font-medium text-primary'>{props.children}</span>
    ) : (
      <a
        {...props}
        target='_blank'
        rel='noreferrer'
        className='font-medium text-foreground underline underline-offset-4'
      />
    ),
  p: ({ node: _node, ...props }) => <p {...props} className='break-words' />,
  ul: ({ node: _node, ...props }) => (
    <ul {...props} className='list-disc pl-5' />
  ),
  ol: ({ node: _node, ...props }) => (
    <ol {...props} className='list-decimal pl-5' />
  ),
  blockquote: ({ node: _node, ...props }) => (
    <blockquote
      {...props}
      className='border-l-2 border-border pl-3 text-muted-foreground'
    />
  ),
  code: ({ node: _node, className, ...props }) => (
    <code
      {...props}
      // As large as the text around it: a word set apart, not a button. A tint of the text, not `bg-muted`, so it shows
      // on a tinted surface as well, such as a message's bubble.
      className={cn(
        'rounded-[0.25em] bg-foreground/[0.06] px-[0.35em] py-[0.1em] font-mono text-[0.92em]',
        className,
      )}
    />
  ),
  pre: ({ node: _node, ...props }) => (
    <pre
      {...props}
      className='overflow-x-auto rounded-md bg-foreground/[0.06] p-3 font-mono text-xs [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-[1em]'
    />
  ),
  // The sizes the rich text editor writes them in, so a heading reads after posting as it did while written.
  h1: ({ node: _node, ...props }) => (
    <p {...props} className='text-lg font-semibold' />
  ),
  h2: ({ node: _node, ...props }) => (
    <p {...props} className='text-base font-semibold' />
  ),
  h3: ({ node: _node, ...props }) => <p {...props} className='font-semibold' />,
  table: ({ node: _node, ...props }) => (
    <div className='overflow-x-auto'>
      <table {...props} className='w-full border-collapse text-left' />
    </div>
  ),
  th: ({ node: _node, ...props }) => (
    <th {...props} className='border-b px-2 py-1 font-medium' />
  ),
  td: ({ node: _node, ...props }) => (
    <td {...props} className='border-b px-2 py-1' />
  ),
  img: ({ node: _node, alt }) => <span>{alt}</span>,
};

/** How a text's own files show: the caller knows them, and every other image stays its text. */
export interface MarkdownAttachments {
  /** The file a URL names, if it names one. */
  readonly urlOf: (url: string) => string | undefined;
  readonly image: (id: string, alt: string | undefined) => ReactNode;
  readonly link: (id: string, children: ReactNode) => ReactNode;
}

export function Markdown({
  children,
  className,
  attachment,
}: {
  readonly children: string;
  readonly className?: string;
  readonly attachment?: MarkdownAttachments;
}): ReactElement {
  const shown = useMemo<Components>(
    () =>
      attachment
        ? {
            ...components,
            img: ({ node: _node, src, alt }) => {
              const id = src ? attachment.urlOf(src) : undefined;
              return id ? attachment.image(id, alt) : <span>{alt}</span>;
            },
            a: ({ node: _node, ...props }) => {
              const id = props.href ? attachment.urlOf(props.href) : undefined;
              if (id) return attachment.link(id, props.children);
              const Link = components.a as (
                linkProps: typeof props,
              ) => ReactElement;
              return <Link {...props} />;
            },
          }
        : components,
    [attachment],
  );
  return (
    <div
      className={cn(
        'flex flex-col gap-2 text-sm text-foreground [overflow-wrap:anywhere]',
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={shown}
        // A text's own files and its mentions keep their address until they are found; everything else as the default
        // cleans it.
        urlTransform={(url) =>
          attachment?.urlOf(url) || url.startsWith('mention://')
            ? url
            : defaultUrlTransform(url)
        }
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
