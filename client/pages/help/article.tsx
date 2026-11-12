import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link, useParams } from 'react-router';

import { Markdown } from '#components/markdown';
import { Skeleton } from '#components/ui/skeleton';
import { useListData } from '#hooks/use-list-data';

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
    <main className='mx-auto flex min-h-svh w-full max-w-3xl flex-col gap-6 bg-background px-4 py-10'>
      <Link
        className='text-sm text-muted-foreground hover:text-primary'
        to='/help'
      >
        {t('helpCenter.back')}
      </Link>
      {request.error ? (
        <p className='text-muted-foreground'>{t('helpCenter.notFound')}</p>
      ) : article ? (
        <article className='flex flex-col gap-4'>
          <h1 className='text-2xl font-semibold'>{article.title}</h1>
          <Markdown>{article.content}</Markdown>
        </article>
      ) : (
        <Skeleton className='h-60 w-full' />
      )}
    </main>
  );
}
