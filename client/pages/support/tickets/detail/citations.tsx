import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { linkHref } from '#lib/link-href';
import { textLink } from '../../text-link.js';

export interface Citation {
  readonly docId: string;
  readonly title: string;
  readonly scope: string;
  /** The page an external document was read from. */
  readonly url?: string;
}

/**
 * The articles a reply rests on, after its label: an external document opens the page it was read from, a help center
 * article its page in the help center, as the customer reads it, and an internal article the knowledge base; all in
 * another tab, so the ticket stays. The draft card and a
 * run's process show the same row.
 */
export function Citations({
  citations,
}: {
  readonly citations: readonly Citation[];
}): ReactElement | null {
  const { t } = useTranslation();
  if (!citations.length) return null;
  return (
    <p className='flex flex-wrap items-baseline gap-y-1 text-xs text-muted-foreground'>
      {/* The label's own colon is its gap: a full-width one already holds a character's space. */}
      <span>{t('ticketAgent.draftSources')}</span>
      <span className='flex flex-wrap gap-x-3 gap-y-1'>
        {citations.map((citation) => (
          <span key={citation.docId}>
            {citation.url ? (
              <a
                href={linkHref(citation.url)}
                target='_blank'
                rel='noreferrer'
                className={textLink}
              >
                {citation.title}
              </a>
            ) : citation.scope === 'help' || citation.scope === 'internal' ? (
              <Link
                to={
                  citation.scope === 'help'
                    ? `/help/${encodeURIComponent(citation.docId)}`
                    : `/knowledge?space=internal&doc=${encodeURIComponent(citation.docId)}`
                }
                target='_blank'
                className={textLink}
              >
                {citation.title}
              </Link>
            ) : (
              citation.title
            )}
            {citation.scope === 'internal'
              ? ` (${t('knowledge.spaces.internal')})`
              : ''}
          </span>
        ))}
      </span>
    </p>
  );
}

/** Citations as a run's result stores them; anything else is left out. */
// oxlint-disable-next-line react/only-export-components -- A helper of this component, kept beside it.
export function citationsOf(value: unknown): readonly Citation[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is Citation =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as Citation).docId === 'string' &&
      typeof (item as Citation).title === 'string' &&
      typeof (item as Citation).scope === 'string',
  );
}
