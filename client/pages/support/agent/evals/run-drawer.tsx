import type { ReactElement } from 'react';
import { useParams } from 'react-router';

import { RouteDrawer } from '#components/route-drawer';

import { SETTINGS_IN_DRAWER } from '../../channel-settings-drawer.js';
import { EvalRunView } from './detail.js';
import { useEvalRun } from './run-request.js';

/**
 * Route `/settings/agent-evals/runs/:runId`: one evaluation in a drawer over the Evaluations page, as its page
 * (`/settings/agent-evals/:runId`) shows it, with a way to open that page in full. The one before it opens in the drawer too.
 */
export default function EvalRunDrawer(): ReactElement {
  const { runId = '' } = useParams();
  const evaluation = useEvalRun(runId);
  return (
    <RouteDrawer
      className='sm:max-w-5xl'
      title={evaluation.title}
      pageTo={`/settings/agent-evals/${encodeURIComponent(runId)}`}
      asPage
    >
      <EvalRunView
        evaluation={evaluation}
        className={`${SETTINGS_IN_DRAWER} [&>div>header]:pr-13`}
      />
    </RouteDrawer>
  );
}
