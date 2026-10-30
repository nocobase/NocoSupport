import type { ReactElement } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { cn } from 'cn';

// Markdown written by people (ticket descriptions and timeline entries): GitHub-flavoured, raw HTML ignored
// (react-markdown never renders it without a rehype plugin), every element styled with the theme's tokens.
const components: Components = {
  a: ({ node: _node, ...props }) => (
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
      className={cn('rounded-sm bg-muted px-1 font-mono text-xs', className)}
    />
  ),
  pre: ({ node: _node, ...props }) => (
    <pre
      {...props}
      className='overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs [&_code]:bg-transparent [&_code]:p-0'
    />
  ),
  h1: ({ node: _node, ...props }) => (
    <p {...props} className='text-base font-medium' />
  ),
  h2: ({ node: _node, ...props }) => (
    <p {...props} className='text-base font-medium' />
  ),
  h3: ({ node: _node, ...props }) => <p {...props} className='font-medium' />,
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

export function Markdown({
  children,
  className,
}: {
  readonly children: string;
  readonly className?: string;
}): ReactElement {
  return (
    <div
      className={cn(
        'flex flex-col gap-2 text-sm text-foreground [overflow-wrap:anywhere]',
        className,
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
