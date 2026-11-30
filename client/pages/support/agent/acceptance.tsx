import { useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
import type { ReactElement, ReactNode } from 'react';
import { Link } from 'react-router';

import { type ActionStats, acceptanceOf } from './results-types.js';

/**
 * A rate's colour, so a card is read before its number is: most of it held, a good part did not, or less than half
 * did. The bars are the page's own, for reading at a glance, and gate nothing.
 */
const RATE_TONES = {
  good: 'text-(--status-success)',
  fair: 'text-(--status-warning)',
  poor: 'text-destructive',
} as const;
const rateTone = (held: number, total: number): keyof typeof RATE_TONES => {
  const percent = Math.round((held / total) * 100);
  return percent >= 80 ? 'good' : percent >= 50 ? 'fair' : 'poor';
};

/** What triage sets on a ticket without asking: judged by how much of it stays, not by who accepted it. */
const SET_DIRECTLY: ReadonlySet<string> = new Set(['addTag', 'setPriority']);

/**
 * How one action did, as a card at the head of the page that lists what the figure is made of: the action's name,
 * its rate large, named Acceptance as the row of its capability's card is that led here (what triage set and what
 * the look grouped stand until a person takes them back, and are counted accepted while they stand), and under it
 * the counts the rate is made of. Two actions of one
 * capability are two cards side by side.
 *
 * What a look for the same problem was not sure of is no part of this rate, and has a card of its own beside it
 * (`DoubtsCard`): the look set nothing there for a person to keep or take back.
 */
export function AcceptanceCard({
  row,
  title,
  to,
}: {
  readonly row: ActionStats;
  /** In place of the action's name: the customer agent's drafts are named as its trial. */
  readonly title?: string;
  /** Where its counts lead, the runs they are made of. */
  readonly to?: string;
}): ReactElement {
  const { t } = useTranslation();
  const { total, held } = acceptanceOf(row);
  return (
    <div
      data-acceptance-card={row.action}
      className='flex flex-col gap-1.5 rounded-lg border bg-card px-4 py-3.5'
    >
      <dt className='text-sm text-muted-foreground'>
        {title ?? t(`agentSettings.actions.${row.action}`)}
      </dt>
      <dd className='flex flex-col gap-1.5'>
        {total ? (
          <>
            <span className='flex items-baseline gap-2'>
              <span
                data-rate-tone={rateTone(held, total)}
                className={cn(
                  'text-2xl leading-none font-semibold tabular-nums',
                  RATE_TONES[rateTone(held, total)],
                )}
              >
                {Math.round((held / total) * 100)}%
              </span>
              <span className='text-sm text-muted-foreground'>
                {t('agentSettings.facts.labels.acceptance')}
              </span>
            </span>
            <CountsLine to={to}>
              {SET_DIRECTLY.has(row.action)
                ? t('agentSettings.kept', {
                    set: total,
                    kept: held,
                    changed: row.rejected,
                  })
                : row.action === 'linkTask'
                  ? t('agentSettings.grouped', {
                      total,
                      held,
                      rejected: row.rejected,
                    })
                  : t('agentSettings.decided', {
                      accepted: row.accepted,
                      edited: row.edited,
                      rejected: row.rejected,
                    })}
            </CountsLine>
          </>
        ) : (
          // Nothing set yet says so, rather than 0%.
          <span className='text-sm text-muted-foreground'>
            {t('agentSettings.noDecisions')}
          </span>
        )}
        {/* The customer agent's drafts its words would have kept for a person even when sending: not in the rate, as
            not in the bar for sending, and said apart so the counts above still add up. */}
        {row.held ? (
          <span className='text-xs text-muted-foreground tabular-nums'>
            {t('agentSettings.heldApart', { count: row.held })}
          </span>
        ) : null}
      </dd>
    </div>
  );
}

/**
 * The counts under a card's rate: a link to the runs they are made of where it has one, drawn with the dotted line the
 * pages draw under a link set in quiet words.
 */
function CountsLine({
  to,
  children,
}: {
  readonly to?: string;
  readonly children: ReactNode;
}): ReactElement {
  return to ? (
    <Link
      to={to}
      replace
      className='self-start text-xs text-muted-foreground tabular-nums underline decoration-dotted decoration-from-font underline-offset-4 transition-colors hover:text-primary focus-visible:text-primary'
    >
      {children}
    </Link>
  ) : (
    <span className='text-xs text-muted-foreground tabular-nums'>
      {children}
    </span>
  );
}

/**
 * The customer agent's replies sent directly, beside its trial: of those it sent itself, how many nobody found wrong,
 * and those that were, by what turned them (a person marked it wrong, the review after sending scored it poor, the
 * customer asked for a person). Read apart from the drafts, as a reply sent and left alone was judged by nobody.
 */
export function DirectCard({
  row,
  to,
}: {
  readonly row: ActionStats;
  readonly to?: string;
}): ReactElement {
  const { t } = useTranslation();
  const direct = row.direct ?? { flagged: 0, poorReview: 0, handedOver: 0 };
  const wrong = direct.flagged + direct.poorReview + direct.handedOver;
  const total = row.sent + wrong;
  return (
    <div
      data-acceptance-card='direct'
      className='flex flex-col gap-1.5 rounded-lg border bg-card px-4 py-3.5'
    >
      <dt className='text-sm text-muted-foreground'>
        {t('agentSettings.customerLevels.auto')}
      </dt>
      <dd className='flex flex-col gap-1.5'>
        {total ? (
          <>
            <span className='flex items-baseline gap-2'>
              <span
                data-rate-tone={rateTone(row.sent, total)}
                className={cn(
                  'text-2xl leading-none font-semibold tabular-nums',
                  RATE_TONES[rateTone(row.sent, total)],
                )}
              >
                {Math.round((row.sent / total) * 100)}%
              </span>
              <span className='text-sm text-muted-foreground'>
                {t('agentSettings.directRate')}
              </span>
            </span>
            <CountsLine to={to}>
              {t('agentSettings.directCounts', { total, ...direct })}
            </CountsLine>
          </>
        ) : (
          <span className='text-sm text-muted-foreground'>
            {t('agentSettings.noDirect')}
          </span>
        )}
      </dd>
    </div>
  );
}

/**
 * A capability's figures counted together, as the first card where it has more than one: the rate its card in Agent
 * settings says, here beside the figures it is made of, so that 75% and 0% are seen to make 60% by their counts
 * and not by their average.
 */
export function OverallCard({
  rows,
}: {
  readonly rows: readonly ActionStats[];
}): ReactElement {
  const { t } = useTranslation();
  const figures = rows.map((row) => acceptanceOf(row));
  const total = figures.reduce((sum, one) => sum + one.total, 0);
  const held = figures.reduce((sum, one) => sum + one.held, 0);
  const count = (key: 'accepted' | 'edited' | 'rejected') =>
    rows.reduce((sum, row) => sum + row[key], 0);
  return (
    <div
      data-acceptance-card='overall'
      className='flex flex-col gap-1.5 rounded-lg border bg-card px-4 py-3.5'
    >
      <dt className='text-sm text-muted-foreground'>
        {t('agentSettings.overall')}
      </dt>
      <dd className='flex flex-col gap-1.5'>
        {total ? (
          <>
            <span className='flex items-baseline gap-2'>
              <span
                data-rate-tone={rateTone(held, total)}
                className={cn(
                  'text-2xl leading-none font-semibold tabular-nums',
                  RATE_TONES[rateTone(held, total)],
                )}
              >
                {Math.round((held / total) * 100)}%
              </span>
              <span className='text-sm text-muted-foreground'>
                {t('agentSettings.facts.labels.acceptance')}
              </span>
            </span>
            <span className='text-xs text-muted-foreground tabular-nums'>
              {rows.every((row) => SET_DIRECTLY.has(row.action))
                ? t('agentSettings.kept', {
                    set: total,
                    kept: held,
                    changed: count('rejected'),
                  })
                : t('agentSettings.decided', {
                    accepted: count('accepted'),
                    edited: count('edited'),
                    rejected: count('rejected'),
                  })}
            </span>
          </>
        ) : (
          <span className='text-sm text-muted-foreground'>
            {t('agentSettings.noDecisions')}
          </span>
        )}
      </dd>
    </div>
  );
}

/**
 * What the look for the same problem was not sure of (the `maybeSame` figures), as a card beside what it grouped:
 * how many of those a person answered were the same problem after all, over how many there were and how each was
 * answered. A high rate says the look held back where it could have grouped, which the rate of what it grouped,
 * counting only what it was sure of, cannot say.
 */
export function DoubtsCard({
  doubts,
}: {
  readonly doubts: ActionStats;
}): ReactElement {
  const { t } = useTranslation();
  const answered = doubts.accepted + doubts.rejected;
  const count = answered + doubts.pending;
  return (
    <div
      data-acceptance-card='maybeSame'
      className='flex flex-col gap-1.5 rounded-lg border bg-card px-4 py-3.5'
    >
      <dt className='text-sm text-muted-foreground'>
        {t('agentSettings.doubtsTitle')}
      </dt>
      <dd className='flex flex-col gap-1.5'>
        {answered ? (
          <span className='flex items-baseline gap-2'>
            <span className='text-2xl leading-none font-semibold tabular-nums'>
              {Math.round((doubts.accepted / answered) * 100)}%
            </span>
            <span className='text-sm text-muted-foreground'>
              {t('agentSettings.doubtsRate')}
            </span>
          </span>
        ) : (
          // Nobody has answered one yet: no rate, rather than 0%.
          <span className='text-sm text-muted-foreground'>
            {t(
              count
                ? 'agentSettings.doubtsUnanswered'
                : 'agentSettings.noDecisions',
            )}
          </span>
        )}
        {count ? (
          <span className='text-xs text-muted-foreground tabular-nums'>
            {t('agentSettings.doubtsCounts', {
              total: count,
              same: doubts.accepted,
              apart: doubts.rejected,
              pending: doubts.pending,
            })}
          </span>
        ) : null}
      </dd>
    </div>
  );
}
