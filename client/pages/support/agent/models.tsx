import { modelsRoute } from '@nocobase/app-plugin-agents/client/routes';
import { lazy, Suspense, type ReactElement } from 'react';

// The Agents plugin's own page, loaded as its route would load it.
const Models = lazy(modelsRoute.componentLoader);

/**
 * Route `/settings/models`: the Agents plugin's model services, where the keys are kept, in System settings › AI. The
 * page is the plugin's, put in place of its own through `routeComponentOverrides` (`client/runtime.ts`) only to colour
 * a service that is on.
 */
export default function AgentModelsPage(): ReactElement {
  return (
    // The plugin draws a service's status with its own badge and takes no option for its colour: on is its
    // `secondary` variant, a grey that reads as off. Here it is the green every "on" has in this application
    // (`StatusBadge`'s success tone), set from outside on the one badge of that variant in the table's rows; the
    // wrapper takes no box of its own (`contents`). Should the plugin colour it itself, this goes.
    <div className='contents [&_td_.bg-secondary]:bg-(--status-success-background) [&_td_.bg-secondary]:text-(--status-success)'>
      <Suspense fallback={null}>
        <Models />
      </Suspense>
    </div>
  );
}
