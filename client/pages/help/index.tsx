import { useTranslation } from '@nocobase/i18n/client';
import { ChevronRightIcon, SearchIcon, XIcon } from 'lucide-react';
import { type ReactElement, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '#components/ui/input-group';
import { Skeleton } from '#components/ui/skeleton';
import { Highlighted } from '#components/highlighted';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

import { HelpIcon, HelpNav } from './nav.js';
import { HelpShell } from './shell.js';
import type { HelpArticle } from './tree.js';

type Article = HelpArticle;

/** Route `/help`: the help center, for anyone with no account. */
export default function HelpCenterPage(): ReactElement {
  const { t } = useTranslation();
  // The search is the address's (`?q=`): the way back from an article it found returns to it, and the header's search
  // asks for one by it. What is typed goes into the address a moment after typing stops; the box follows the address
  // when something else changes it.
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const [text, setText] = useState(q);
  const [followed, setFollowed] = useState(q);
  if (q !== followed) {
    setFollowed(q);
    if (q !== text.trim()) setText(q);
  }
  useEffect(() => {
    const next = text.trim();
    if (next === q) return;
    const timer = window.setTimeout(
      () => setParams(next ? { q: next } : {}, { replace: true }),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [text, q, setParams]);
  const [focused, setFocused] = useState(false);
  // Someone searching: the search rises to the top of the page, smoothly, to leave the screen to what it finds.
  const searching = focused || text.trim() !== '';
  // The whole list and a search are read apart: a search shows its own results only, the last search's while the
  // next is on its way, never the whole list as though it had found everything.
  const all = useListData<{ data: Article[] }>('publicHelp');
  const search = useListData<{ data: Article[] }>(
    `publicHelp?q=${encodeURIComponent(q)}`,
    { keepPreviousData: true, active: Boolean(q) },
  );
  const request = q ? search : all;
  const articles = request.data?.data;
  // Read, and nothing published: the contents say so, and no line under the heading invites anyone to browse them.
  const noArticles = all.data?.data.length === 0;
  return (
    <HelpShell>
      {/* Where to start: what the page is for, and the search, at the width of a sentence. */}
      {/* From lg up, the contents beside it and nothing under it, it stands a way down the screen; below lg the contents
          are under it. Once the search is clicked it rises to the top for what it finds. */}
      {/* ui-component-exception: The search stands a share of the screen's height down (22svh) from lg up; the spacing scale has fixed lengths only, which put it too high on a tall screen and too low on a short one. */}
      <section
        className={cn(
          'flex flex-col items-center gap-4 text-center transition-[padding] duration-300 ease-out motion-reduce:transition-none',
          searching ? 'pt-2 sm:pt-4' : 'pt-6 sm:pt-10 lg:pt-[22svh]',
        )}
      >
        <h1 className='text-3xl font-semibold tracking-tight text-balance sm:text-4xl'>
          {t('helpCenter.heading')}
        </h1>
        {noArticles ? null : (
          <p className='max-w-xl text-pretty text-muted-foreground'>
            <span className='lg:hidden'>{t('helpCenter.subheading')}</span>
            <span className='hidden lg:inline'>
              {t('helpCenter.subheadingWide')}
            </span>
          </p>
        )}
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
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
            />
            {text ? (
              <InputGroupAddon
                align='inline-end'
                className='pr-3 has-[>button]:mr-0'
              >
                {/* Empties the search and leaves the cursor in it, so the search stays where it rose to. */}
                <InputGroupButton
                  size='icon-xs'
                  aria-label={t('helpCenter.clearSearch')}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setText('');
                    setParams({}, { replace: true });
                  }}
                >
                  <XIcon />
                </InputGroupButton>
              </InputGroupAddon>
            ) : null}
          </InputGroup>
        )}
      </section>
      {request.error ? (
        <p className='text-center text-muted-foreground'>
          {t('helpCenter.closed')}
        </p>
      ) : !q ? (
        // Below lg, where the contents are not beside the page: under the search, as a card.
        <div className='rounded-xl border bg-card p-3 lg:hidden'>
          <HelpNav />
        </div>
      ) : !articles ? (
        <div className='mx-auto flex w-full max-w-3xl flex-col gap-2'>
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className='h-16 rounded-lg' />
          ))}
        </div>
      ) : !articles.length ? (
        <p className='text-center text-muted-foreground'>
          {t('helpCenter.empty')}
        </p>
      ) : (
        <div className='mx-auto flex w-full max-w-3xl flex-col gap-3'>
          <p className='px-1 text-sm text-muted-foreground'>
            {t('helpCenter.found', { count: articles.length })}
          </p>
          <ResultList articles={articles} words={q} />
        </div>
      )}
    </HelpShell>
  );
}

/**
 * What a search found, best first, as one list under the search at about its width: each by its title and a line of
 * what it says, so the eye runs down the titles.
 */
/** A searched word, in bold on a light tint, in a result's title and excerpt. */
const MARK = 'bg-primary/10 font-semibold text-foreground';

function ResultList({
  articles,
  words,
}: {
  readonly articles: readonly Article[];
  readonly words: string;
}): ReactElement {
  return (
    <ul className='flex flex-col divide-y overflow-hidden rounded-xl border bg-card'>
      {articles.map((article) => (
        <li key={article.id}>
          <Link
            to={`/help/${article.id}`}
            state={{ search: words }}
            className='group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:outline-none'
          >
            <HelpIcon
              article={article}
              className='mt-0.5 size-4 shrink-0 text-muted-foreground group-hover:text-primary'
            />
            <span className='flex min-w-0 flex-1 flex-col gap-1 text-left'>
              <span className='truncate font-medium group-hover:text-primary'>
                <Highlighted
                  text={article.title}
                  words={words}
                  className={MARK}
                />
              </span>
              {/* What it says where it matched, the searched words marked; its summary where nothing matched in it. */}
              {article.excerpt || article.summary ? (
                <span className='truncate text-sm text-muted-foreground'>
                  <Highlighted
                    text={article.excerpt || article.summary}
                    words={words}
                    className={MARK}
                  />
                </span>
              ) : null}
            </span>
            <ChevronRightIcon
              aria-hidden
              className='mt-0.5 size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary'
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
