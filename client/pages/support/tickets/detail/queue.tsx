import { useLocale, useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link, useLocation } from 'react-router';

import { cn } from 'cn';

import { TagBadge } from '../../badges.js';
import { relativeTime } from '../../list-row-styles.js';
import { SummarySlaTag } from '../sla-tag.js';
import type { TicketSummary } from '../types.js';
import { useLiveSummarySla } from './live-sla.js';

/**
 * The tickets of the list the ticket was opened from, beside its page, as Plain and Chatwoot keep the inbox beside a
 * conversation: the same view, filters, order and page, the open ticket marked. A click opens another in its place.
 */
export function TicketQueue({
  tickets,
  currentId,
}: {
  readonly tickets: readonly TicketSummary[];
  readonly currentId: string;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const location = useLocation();
  return (
    <nav aria-label={t('tickets.title')}>
      <ul className='flex flex-col'>
        {tickets.map((ticket) => {
          const current = ticket.id === currentId;
          const company = ticket.company
            ? ticket.company.shortName || ticket.company.name
            : null;
          return (
            <li key={ticket.id}>
              <Link
                // A sibling of this ticket's route, under the list it came from, with its filters.
                to={{
                  pathname: `../${encodeURIComponent(ticket.id)}`,
                  search: location.search,
                }}
                relative='route'
                // In place of the open ticket: Back still leaves for the list, not through each ticket looked at.
                replace
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'flex flex-col gap-1 border-b px-4 py-3 text-sm transition-colors outline-none hover:bg-hover focus-visible:bg-hover',
                  current && 'bg-tint hover:bg-tint',
                )}
              >
                <span className='flex min-w-0 items-baseline gap-2'>
                  <span className='shrink-0 text-muted-foreground tabular-nums'>
                    {t('tickets.number', { number: ticket.number })}
                  </span>
                  <span
                    className={cn(
                      'min-w-0 flex-1 truncate',
                      current ? 'font-semibold' : 'font-medium',
                    )}
                  >
                    {ticket.title}
                  </span>
                  <span
                    className='shrink-0 text-xs whitespace-nowrap text-muted-foreground'
                    title={new Date(ticket.updatedAt).toLocaleString(locale)}
                  >
                    {relativeTime(ticket.updatedAt, locale)}
                  </span>
                </span>
                <span className='flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground'>
                  {ticket.priority === 'urgent' ? (
                    // The one priority worth a mark in a narrow column.
                    <span
                      aria-label={t('services.priority.urgent')}
                      className='size-1.5 shrink-0 rounded-full bg-destructive'
                    />
                  ) : null}
                  <span className='truncate'>
                    {[t(`tickets.status.${ticket.status}`), company]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  {/* A done ticket's SLA is history. */}
                  {ticket.status !== 'done' ? (
                    <QueueSlaTag sla={ticket.sla} />
                  ) : null}
                </span>
                {ticket.tags.length > 0 ? (
                  <span className='flex min-w-0 items-center gap-2.5 text-muted-foreground'>
                    {ticket.tags.slice(0, 2).map((tag) => (
                      <TagBadge key={tag.id} tag={tag} />
                    ))}
                    {ticket.tags.length > 2 ? (
                      <span className='shrink-0 text-xs'>
                        +{ticket.tags.length - 2}
                      </span>
                    ) : null}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** What needs someone soon, and nothing else; the rest of its line gives way to it. */
function QueueSlaTag({
  sla: read,
}: {
  readonly sla: TicketSummary['sla'];
}): ReactElement | null {
  const sla = useLiveSummarySla(read);
  if (sla.status !== 'warning' && sla.status !== 'breached') return null;
  return (
    <span className='ml-auto shrink-0'>
      <SummarySlaTag read={read} sla={sla} size='sm' />
    </span>
  );
}
