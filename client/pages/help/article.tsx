import { useTranslation } from '@nocobase/i18n/client';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link, useLocation, useParams } from 'react-router';

import { Markdown } from '#components/markdown';
import { Skeleton } from '#components/ui/skeleton';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

import { HelpIcon } from './nav.js';
import { HelpShell } from './shell.js';
import type { HelpArticle } from './tree.js';

interface Article extends HelpArticle {
  readonly content: string;
}

/** Route `/help/:articleId`: one article of the help center. */
export default function HelpArticlePage(): ReactElement {
  const { t } = useTranslation();
  const { articleId = '' } = useParams();
  const request = useListData<{ data: Article }>(
    `publicHelp/${encodeURIComponent(articleId)}`,
  );
  const article = request.data?.data;
  // Opened from a search's results: the way back returns to them, at every width.
  const search = (useLocation().state as { search?: unknown } | null)?.search;
  const fromSearch = typeof search === 'string' && search ? search : null;
  return (
    <HelpShell currentId={articleId}>
      {/* The article on a sheet of its own, the way back at its top where the contents are not beside it (below lg), and
          the articles before and after it at its end. */}
      {/* At least as tall as the screen leaves it under the header and the page's padding, so a short article still has
          the ones before and after it at the bottom of the screen. */}
      <div className='flex min-h-[calc(100svh-(--spacing(28)))] flex-col gap-3 rounded-xl border bg-card px-5 py-5 sm:min-h-[calc(100svh-(--spacing(32)))] sm:px-10 sm:pt-6 sm:pb-6 lg:min-h-[calc(100svh-(--spacing(28)))]'>
        <Link
          className={cn(
            '-ml-1.5 inline-flex w-fit items-center gap-0.5 text-sm text-muted-foreground hover:text-primary',
            !fromSearch && 'lg:hidden',
          )}
          to={
            fromSearch ? `/help?q=${encodeURIComponent(fromSearch)}` : '/help'
          }
        >
          <ChevronLeftIcon aria-hidden className='size-4' />
          {fromSearch ? t('helpCenter.backToResults') : t('helpCenter.back')}
        </Link>
        {request.error ? (
          <p className='text-muted-foreground'>{t('helpCenter.notFound')}</p>
        ) : article ? (
          <article className='flex flex-1 flex-col gap-6'>
            {/* The title set off from the text under it by a rule. */}
            <div className='flex flex-col gap-2 border-b pb-5'>
              <h1 className='text-2xl font-semibold tracking-tight text-pretty sm:text-3xl'>
                {article.title}
              </h1>
              {/* An uploaded file is shown by the text read out of it: which file that text is. */}
              {article.kind === 'file' && article.filename ? (
                <FileName article={article} />
              ) : null}
            </div>
            {/* Read rather than glanced at: larger type and room between lines, and a table's first column and its
                  headings kept on one line, which breaking anywhere left one character wide. */}
            {/* A plain-text file's text as it was written, its lines kept; Markdown would run them together. */}
            {article.kind === 'file' &&
            /\.txt$/i.test(article.filename ?? '') ? (
              // ui-component-exception: The article's reading size, 15px, between text-sm and text-base; the font scale has no step there.
              <p className='text-[15px] leading-7 whitespace-pre-wrap'>
                {article.content}
              </p>
            ) : (
              // ui-component-exception: The article's reading size, 15px, between text-sm and text-base; the font scale has no step there.
              <Markdown className='gap-3 text-[15px] leading-7 [overflow-wrap:normal] [&_h2]:mt-4 [&_h3]:mt-2 [&_td:first-child]:whitespace-nowrap [&_th]:whitespace-nowrap'>
                {article.content}
              </Markdown>
            )}
            {/* Pushed to the bottom of the sheet, and at least a little more room than the text's own gap above it. */}
            <div className='mt-auto pt-4'>
              <Neighbours currentId={articleId} />
            </div>
          </article>
        ) : (
          <div className='flex flex-col gap-4'>
            <Skeleton className='h-8 w-2/3' />
            <Skeleton className='h-60 w-full' />
          </div>
        )}
      </div>
    </HelpShell>
  );
}

function FileName({ article }: { readonly article: Article }): ReactElement {
  return (
    <p className='flex items-center gap-1.5 text-sm text-muted-foreground'>
      <HelpIcon article={article} className='size-4 shrink-0' />
      <span className='min-w-0 truncate'>{article.filename}</span>
    </p>
  );
}

/**
 * At the article's end, at the bottom of the screen when it is short: the articles before and after it in the help
 * center's order, the order of its contents, each by its title; nothing on a side with none.
 */
function Neighbours({
  currentId,
}: {
  readonly currentId: string;
}): ReactElement | null {
  const { t } = useTranslation();
  const request = useListData<{ data: HelpArticle[] }>('publicHelp');
  const articles = request.data?.data;
  const index = articles?.findIndex((item) => item.id === currentId) ?? -1;
  if (!articles || index < 0) return null;
  const previous = articles[index - 1];
  const next = articles[index + 1];
  if (!previous && !next) return null;
  return (
    // Below sm the two side by side by their words alone, the titles left out to keep them to one row.
    <nav className='grid grid-cols-2 gap-3 border-t pt-6'>
      {previous ? (
        <Neighbour
          article={previous}
          label={t('helpCenter.previous')}
          side='previous'
        />
      ) : (
        <span />
      )}
      {next ? (
        <Neighbour article={next} label={t('helpCenter.next')} side='next' />
      ) : null}
    </nav>
  );
}

function Neighbour({
  article,
  label,
  side,
}: {
  readonly article: HelpArticle;
  readonly label: string;
  readonly side: 'previous' | 'next';
}): ReactElement {
  return (
    <Link
      to={`/help/${article.id}`}
      title={article.title}
      className={cn(
        'group flex flex-col gap-1 rounded-lg border px-3 py-2.5 transition-colors hover:border-primary/40 sm:px-4 sm:py-3',
        side === 'next' && 'items-end text-right',
      )}
    >
      <span
        className={cn(
          'flex items-center gap-0.5 text-sm text-muted-foreground group-hover:text-primary sm:text-xs sm:group-hover:text-muted-foreground',
          side === 'next' && 'flex-row-reverse',
        )}
      >
        {side === 'previous' ? (
          <ChevronLeftIcon aria-hidden className='size-3.5' />
        ) : (
          <ChevronRightIcon aria-hidden className='size-3.5' />
        )}
        {label}
      </span>
      <span className='line-clamp-2 text-sm font-medium group-hover:text-primary max-sm:hidden'>
        {article.title}
      </span>
    </Link>
  );
}
