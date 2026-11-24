import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Outlet, useParams } from 'react-router';

import { RouteDrawer } from '#components/route-drawer';

import { SETTINGS_IN_DRAWER } from '../../channel-settings-drawer.js';
import { EvalSetView } from './set.js';
import { useEvalSetName } from './types.js';

/**
 * Routes `/agent-evals/cases/:evalSet` and `/agent-settings/evals/:evalSet`: a set's cases in a drawer over the
 * Evaluations page, or over Agent settings from the card of the capability the set checks, as the set's page
 * (`/agent-evals/sets/:evalSet`) shows them, with a way to open that page in full.
 */
export default function EvalSetDrawer(): ReactElement {
  const { t } = useTranslation();
  const { evalSet = '' } = useParams();
  const setName = useEvalSetName();
  return (
    <RouteDrawer
      className='sm:max-w-4xl'
      title={t('agentEvals.setPage.title', { set: setName(evalSet) })}
      pageTo={`/agent-evals/sets/${encodeURIComponent(evalSet)}`}
      asPage
    >
      <EvalSetView evalSet={evalSet} className={SETTINGS_IN_DRAWER} />
      <Outlet />
    </RouteDrawer>
  );
}
