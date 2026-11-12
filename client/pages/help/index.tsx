import { useTranslation } from '@nocobase/i18n/client';
import { SearchIcon } from 'lucide-react';
import { type ReactElement, useEffect, useState } from 'react';
import { Link } from 'react-router';

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#components/ui/input-group';
import { Skeleton } from '#components/ui/skeleton';
import { useListData } from '#hooks/use-list-data';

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
    <main className='mx-auto flex min-h-svh w-full max-w-3xl flex-col gap-6 bg-background px-4 py-10'>
      <h1 className='text-2xl font-semibold'>{t('helpCenter.title')}</h1>
      {request.error ? (
        <p className='text-muted-foreground'>{t('helpCenter.closed')}</p>
      ) : (
        <>
          <InputGroup>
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
          {!articles ? (
            <Skeleton className='h-40 w-full' />
          ) : !articles.length ? (
            <p className='text-muted-foreground'>{t('helpCenter.empty')}</p>
          ) : (
            [...groups].map(([folder, items]) => (
              <section key={folder} className='flex flex-col gap-2'>
                {folder ? (
                  <h2 className='text-sm font-medium text-muted-foreground'>
                    {folder}
                  </h2>
                ) : null}
                <ul className='flex flex-col divide-y'>
                  {items.map((article) => (
                    <li key={article.id} className='py-3'>
                      <Link
                        className='font-medium hover:text-primary'
                        to={`/help/${article.id}`}
                      >
                        {article.title}
                      </Link>
                      {article.summary ? (
                        <p className='mt-1 text-sm text-muted-foreground'>
                          {article.summary}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </main>
  );
}
