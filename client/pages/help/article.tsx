import { useTranslation } from '@nocobase/i18n/client';
import { ChevronLeftIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link, useParams } from 'react-router';

import { Markdown } from '#components/markdown';
import { Skeleton } from '#components/ui/skeleton';
import { useListData } from '#hooks/use-list-data';

import { HelpShell } from './shell.js';

interface Article {
  readonly title: string;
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
  return (
    <HelpShell>
      {/* The article on a sheet of its own, as wide as the list it was opened from, the way back at its top. */}
      <div className='flex flex-col gap-3 rounded-xl border bg-card px-5 py-5 sm:px-10 sm:pt-6 sm:pb-10'>
        <Link
          className='-ml-1.5 inline-flex w-fit items-center gap-0.5 text-sm text-muted-foreground hover:text-primary'
          to='/help'
        >
          <ChevronLeftIcon aria-hidden className='size-4' />
          {t('helpCenter.back')}
        </Link>
        {request.error ? (
          <p className='text-muted-foreground'>{t('helpCenter.notFound')}</p>
        ) : article ? (
          <article className='flex flex-col gap-6'>
            <h1 className='text-2xl font-semibold tracking-tight text-balance sm:text-3xl'>
              {article.title}
            </h1>
            {/* Read rather than glanced at: larger type and room between lines, and a table's first column and its
                  headings kept on one line, which breaking anywhere left one character wide. */}
            <Markdown className='gap-3 text-[15px] leading-7 [overflow-wrap:normal] [&_h2]:mt-4 [&_h3]:mt-2 [&_td:first-child]:whitespace-nowrap [&_th]:whitespace-nowrap'>
              {article.content}
            </Markdown>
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
