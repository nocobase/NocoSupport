import { useTranslation } from '@nocobase/i18n/client';
import {
  ChevronRightIcon,
  FileTextIcon,
  FolderIcon,
  SearchIcon,
} from 'lucide-react';
import { type ReactElement, useEffect, useState } from 'react';
import { Link } from 'react-router';

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#components/ui/input-group';
import { Skeleton } from '#components/ui/skeleton';
import { useListData } from '#hooks/use-list-data';

import { HelpShell } from './shell.js';

/** One row of `GET /publicHelp`. */
interface Article {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly folder: string | null;
}

/** Route `/help`: the help center, for anyone with no account. */
export default function HelpCenterPage(): ReactElement {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setQ(text.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [text]);
  const request = useListData<{ data: Article[] }>(
    q ? `publicHelp?q=${encodeURIComponent(q)}` : 'publicHelp',
    { keepPreviousData: true },
  );
  const articles = request.data?.data;
  const groups = new Map<string, Article[]>();
  for (const article of articles ?? []) {
    const name = article.folder ?? '';
    groups.set(name, [...(groups.get(name) ?? []), article]);
  }
  return (
    <HelpShell>
      {/* Where to start: what the page is for, and the search, at the width of a sentence. */}
      <section className='flex flex-col items-center gap-4 pt-4 text-center sm:pt-8'>
        <h1 className='text-3xl font-semibold tracking-tight text-balance sm:text-4xl'>
          {t('helpCenter.heading')}
        </h1>
        <p className='max-w-xl text-pretty text-muted-foreground'>
          {t('helpCenter.subheading')}
        </p>
        {request.error ? null : (
          <InputGroup className='mt-2 h-11 w-full max-w-xl bg-card shadow-sm'>
            <InputGroupAddon>
              <SearchIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              aria-label={t('helpCenter.search')}
              placeholder={t('helpCenter.search')}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </InputGroup>
        )}
      </section>
      {request.error ? (
        <p className='text-center text-muted-foreground'>
          {t('helpCenter.closed')}
        </p>
      ) : !articles ? (
        <div className='grid gap-3 sm:grid-cols-2'>
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className='h-20 rounded-xl' />
          ))}
        </div>
      ) : !articles.length ? (
        <p className='text-center text-muted-foreground'>
          {t('helpCenter.empty')}
        </p>
      ) : (
        <div className='flex flex-col gap-8'>
          {q ? (
            <p className='text-sm text-muted-foreground'>
              {t('helpCenter.found', { count: articles.length })}
            </p>
          ) : null}
          {[...groups].map(([folder, items]) => (
            <section key={folder} className='flex flex-col gap-3'>
              {/* Articles kept in no folder are the help center's own, named as all of them. */}
              <h2 className='flex items-center gap-2 text-sm font-medium'>
                <FolderIcon
                  aria-hidden
                  className='size-4 text-muted-foreground'
                />
                {folder || t('helpCenter.allArticles')}
                <span className='font-normal text-muted-foreground tabular-nums'>
                  {items.length}
                </span>
              </h2>
              <ul className='grid gap-3 sm:grid-cols-2'>
                {items.map((article) => (
                  <li key={article.id} className='flex'>
                    <ArticleCard article={article} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </HelpShell>
  );
}

/** An article as a card: its icon, its title and, when it has one, its summary, opening the article. */
function ArticleCard({ article }: { readonly article: Article }): ReactElement {
  return (
    <Link
      to={`/help/${article.id}`}
      className='group flex w-full items-start gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'
    >
      <span className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/8 text-primary'>
        <FileTextIcon aria-hidden className='size-4' />
      </span>
      <span className='flex min-w-0 flex-1 flex-col gap-1 py-0.5'>
        <span className='line-clamp-2 font-medium text-pretty'>
          {article.title}
        </span>
        {article.summary ? (
          <span className='line-clamp-2 text-sm text-muted-foreground'>
            {article.summary}
          </span>
        ) : null}
      </span>
      <ChevronRightIcon
        aria-hidden
        className='mt-2 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary'
      />
    </Link>
  );
}
