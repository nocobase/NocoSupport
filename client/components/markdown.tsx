import { useTranslation } from '@nocobase/i18n/client';
import { WrapTextIcon } from 'lucide-react';
import {
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import ReactMarkdown, {
  type Components,
  defaultUrlTransform,
} from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { cn } from 'cn';

/** A node of the HTML tree Markdown becomes, as far as `trimAfterBreaks` reads it. */
interface HtmlNode {
  readonly type: string;
  readonly tagName?: string;
  value?: string;
  readonly children?: HtmlNode[];
}

/**
 * A line break written as one (two spaces, or a backslash, at a line's end, as mail and the editor write a signature's
 * lines) keeps the newline after it in the text. Where a paragraph keeps its own line breaks (`LongText`), that newline
 * would show as a second break, a blank line after every line; it goes, the break itself standing.
 */
function trimAfterBreaks() {
  const walk = (node: HtmlNode): void => {
    const children = node.children;
    if (!children) return;
    children.forEach((child, index) => {
      const next = children[index + 1];
      if (
        child.type === 'element' &&
        child.tagName === 'br' &&
        next?.type === 'text' &&
        next.value?.startsWith('\n')
      )
        next.value = next.value.slice(1);
      walk(child);
    });
  };
  return (tree: HtmlNode) => walk(tree);
}

/**
 * A code block: its lines as written, scrolled across when long, with a switch to wrap them instead while they are
 * longer than the block or wrapped. `scrollbar-color: auto`: the page's scrolling area sets a colour, which is inherited
 * and would make Chromium draw this block's bar as a grey bar on a white track; without it, the application's thin bar,
 * here always shown.
 */
function CodeBlock(props: ComponentProps<'pre'>): ReactElement {
  const { t } = useTranslation();
  const ref = useRef<HTMLPreElement>(null);
  const [wrapped, setWrapped] = useState(false);
  const [long, setLong] = useState(false);
  useEffect(() => {
    const block = ref.current;
    if (!block || typeof ResizeObserver === 'undefined') return;
    const measure = (): void =>
      setLong(block.scrollWidth > block.clientWidth + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(block);
    return () => observer.disconnect();
  }, []);
  return (
    <div className='group/code relative'>
      <pre
        {...props}
        ref={ref}
        className={cn(
          'overflow-x-auto rounded-md bg-foreground/[0.06] p-3 font-mono text-xs [scrollbar-color:auto] [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-[1em]',
          // Its bar always shown while it scrolls across, so that there being more to the right is not hidden.
          !wrapped && 'scroll-shown',
          wrapped && 'whitespace-pre-wrap [overflow-wrap:anywhere]',
        )}
      />
      {long || wrapped ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type='button'
                aria-pressed={wrapped}
                aria-label={t('codeBlock.wrap')}
                onClick={() => setWrapped((value) => !value)}
                className={cn(
                  'absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-md bg-background/80 text-muted-foreground opacity-0 shadow-xs transition-opacity group-hover/code:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none',
                  wrapped && 'text-foreground opacity-100',
                )}
              />
            }
          >
            <WrapTextIcon aria-hidden='true' className='size-3.5' />
          </TooltipTrigger>
          <TooltipContent>
            {wrapped ? t('codeBlock.noWrap') : t('codeBlock.wrap')}
          </TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
}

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
        className='font-medium text-foreground hover:text-primary'
      />
    ),
  p: ({ node: _node, ...props }) => <p {...props} className='break-words' />,
  ul: ({ node: _node, ...props }) => (
    // Bullets and numbers in the primary colour, numbers aligned: as the editor draws them.
    <ul
      {...props}
      className='list-disc pl-5 marker:text-primary [&_ul]:list-[circle] [&>li]:pl-1'
    />
  ),
  ol: ({ node: _node, ...props }) => (
    <ol
      {...props}
      className='list-decimal pl-5 marker:font-medium marker:text-primary marker:tabular-nums [&>li]:pl-1'
    />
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
  pre: ({ node: _node, ...props }) => <CodeBlock {...props} />,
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
  remoteImage,
}: {
  readonly children: string;
  readonly className?: string;
  readonly attachment?: MarkdownAttachments;
  /**
   * How an image at an https address shows, for text written on another platform whose images live there (an issue
   * read from GitHub). Without it such an image stays its text, as everything not the text's own file does.
   */
  readonly remoteImage?: (src: string, alt: string | undefined) => ReactNode;
}): ReactElement {
  const shown = useMemo<Components>(() => {
    const image = (src: string | undefined, alt: string | undefined) => {
      const id = src ? attachment?.urlOf(src) : undefined;
      if (id && attachment) return attachment.image(id, alt);
      if (remoteImage && src?.startsWith('https://'))
        return remoteImage(src, alt);
      return <span>{alt}</span>;
    };
    return attachment
      ? {
          ...components,
          img: ({ node: _node, src, alt }) => image(src, alt),
          a: ({ node: _node, ...props }) => {
            const id = props.href ? attachment.urlOf(props.href) : undefined;
            if (id) return attachment.link(id, props.children);
            const Link = components.a as (
              linkProps: typeof props,
            ) => ReactElement;
            return <Link {...props} />;
          },
        }
      : remoteImage
        ? {
            ...components,
            img: ({ node: _node, src, alt }) => image(src, alt),
          }
        : components;
  }, [attachment, remoteImage]);
  return (
    <div
      className={cn(
        'flex flex-col gap-2 text-sm text-foreground [overflow-wrap:anywhere]',
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[trimAfterBreaks]}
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
