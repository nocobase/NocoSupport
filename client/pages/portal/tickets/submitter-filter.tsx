import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';
import { Link, type To } from 'react-router';

import { Input } from '#components/ui/input';
import { cn } from 'cn';

import { InitialAvatar } from '../../support/initial-avatar.js';
import type { PortalOverview } from '../types.js';

// Past this many a person is quicker typed than looked for.
const SEARCH_FROM = 6;

/** Whose tickets the company's list shows: everyone who has submitted any, with how many, as the card of statuses has them. */
export function SubmitterFilter({
  submitters,
  value,
  linkTo,
}: {
  readonly submitters: PortalOverview['submitters'];
  readonly value: string | undefined;
  /** Where choosing a person leads; null takes the filter off. */
  readonly linkTo: (contactId: string | null) => To;
}): ReactElement {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const words = query.trim().toLowerCase();
  const shown = submitters.filter((person) =>
    person.name.toLowerCase().includes(words),
  );
  return (
    <div className='flex flex-col gap-2'>
      {submitters.length >= SEARCH_FROM ? (
        <Input
          value={query}
          aria-label={t('portal.list.submitter.search')}
          placeholder={t('portal.list.submitter.search')}
          className='h-7'
          onChange={(event) => setQuery(event.target.value)}
        />
      ) : null}
      {/* Out by the rows' padding, so what they hold lines up with the card's title as the statuses' do. */}
      <ul className='-mx-2 flex max-h-64 flex-col gap-0.5 overflow-y-auto'>
        {shown.map((person) => {
          const selected = person.id === value;
          return (
            <li key={person.id}>
              <Link
                // A second click takes the filter off again.
                to={linkTo(selected ? null : person.id)}
                aria-current={selected ? 'true' : undefined}
                className={cn(
                  'flex items-center gap-2 rounded-md px-2 py-1 text-sm outline-none transition-colors hover:bg-tint focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset',
                  selected && 'bg-tint font-medium',
                )}
              >
                <InitialAvatar
                  id={person.id}
                  name={person.name}
                  size='sm'
                  className='data-[size=sm]:size-5 [&_[data-slot=avatar-fallback]]:text-[0.625rem]'
                />
                <span className='min-w-0 flex-1 truncate'>{person.name}</span>
                <span className='font-medium tabular-nums'>
                  {person.ticketCount}
                </span>
              </Link>
            </li>
          );
        })}
        {shown.length === 0 ? (
          <li className='px-2 py-1 text-sm text-muted-foreground'>
            {t('portal.list.submitter.none')}
          </li>
        ) : null}
      </ul>
    </div>
  );
}
