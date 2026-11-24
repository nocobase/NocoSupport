import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Outlet, useOutletContext, useParams } from 'react-router';

import { RouteDrawer } from '#components/route-drawer';

import { SETTINGS_IN_DRAWER } from '../../channel-settings-drawer.js';
import { EvalSetHistoryView } from './history.js';
import type { EvalsOutletContext } from './index.js';

/**
 * Route `/agent-evals/history/:evalSet`: every evaluation of a set in a drawer over the Evaluations page, opened from
 * the foot of the set's card, as the history's page (`/agent-evals/sets/:evalSet/history`) shows it, with a way to
 * open that page in full. One of its evaluations opens in a drawer over this one.
 */
export default function EvalSetHistoryDrawer(): ReactElement {
  const { t } = useTranslation();
  const { evalSet = '' } = useParams();
  // Handed on to the history, which reads the set from the page behind as it would on its own page.
  const context = useOutletContext<EvalsOutletContext>();
  return (
    <RouteDrawer
      className='sm:max-w-5xl'
      title={t('agentEvals.history.title', { skill: evalSet })}
      pageTo={`/agent-evals/sets/${encodeURIComponent(evalSet)}/history`}
      asPage
    >
      <EvalSetHistoryView
        evalSet={evalSet}
        className={`${SETTINGS_IN_DRAWER} [&>header]:pr-13`}
      />
      <Outlet context={context} />
    </RouteDrawer>
  );
}
