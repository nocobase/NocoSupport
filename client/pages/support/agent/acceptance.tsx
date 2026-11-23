import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import type { ActionStats } from './results-types.js';

/** What triage sets on a ticket without asking: judged by how much of it stays, not by who accepted it. */
const SET_DIRECTLY: ReadonlySet<string> = new Set(['addTag', 'setPriority']);

/**
 * How one action did, in words: the same sentence in the acceptance table of Agent settings and at the head of the
 * page that lists what the figure is made of.
 *
 * The look for the same problem is one row of two figures: what it grouped, and under it what it was not sure of
 * (`doubts`, the `maybeSame` row) by how people answered. They are one piece of work, and the second says how much
 * the first, which counts only what the look was sure of, leaves out.
 */
export function AcceptanceFigure({
  row,
  doubts,
}: {
  readonly row: ActionStats;
  readonly doubts?: ActionStats;
}): ReactElement {
  const { t } = useTranslation();
  const doubted = doubts
    ? doubts.accepted + doubts.rejected + doubts.pending
    : 0;
  const decided = row.accepted + row.edited + row.rejected;
  // Triage sets a tag or a priority itself, so nobody accepts one: what tells how it did is how much of what it
  // set a person left alone. A row a person took back is `rejected`; the rest still stand (`sent`, or accepted from
  // when triage only proposed).
  const set = decided + row.sent;
  const kept = set - row.rejected;
  return (
    <>
      {SET_DIRECTLY.has(row.action) ? (
        set ? (
          `${t('agentSettings.keptRate', {
            percent: Math.round((kept / set) * 100),
          })} · ${t('agentSettings.kept', {
            set,
            kept,
            changed: row.rejected,
          })}`
        ) : (
          t('agentSettings.noDecisions')
        )
      ) : row.action === 'linkTask' ? (
        // What the look for the same problem judged holds until a person takes its ticket out, as what
        // triage set does: nobody accepts one by a click, and none waits to be accepted.
        decided ? (
          `${t('agentSettings.groupedRate', {
            percent: Math.round((row.accepted / decided) * 100),
          })} · ${t('agentSettings.grouped', {
            total: decided,
            held: row.accepted,
            rejected: row.rejected,
          })}`
        ) : doubted ? null : (
          t('agentSettings.noDecisions')
        )
      ) : (
        <>
          {decided
            ? `${Math.round((row.accepted / decided) * 100)}% · ${t(
                'agentSettings.decided',
                {
                  accepted: row.accepted,
                  edited: row.edited,
                  rejected: row.rejected,
                },
              )}`
            : t('agentSettings.noDecisions')}
          {row.sent
            ? ` · ${t('agentSettings.sent', { count: row.sent })}`
            : null}
        </>
      )}
      {doubts && doubted ? (
        <span className='block text-xs'>
          {t('agentSettings.doubts', {
            count: doubted,
            same: doubts.accepted,
            apart: doubts.rejected,
            pending: doubts.pending,
          })}
        </span>
      ) : null}
    </>
  );
}
