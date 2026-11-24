import { usePageBreadcrumb } from '@nocobase/app-client';
import { modelsRoute } from '@nocobase/app-plugin-agents/client/routes';
import { useTranslation } from '@nocobase/i18n/client';
import { lazy, Suspense, type ReactElement } from 'react';

// The Agents plugin's own page, loaded as its route would load it.
const Models = lazy(modelsRoute.componentLoader);

/**
 * Route `/models`: the Agents plugin's model services, where the keys are kept, opened from Agent settings rather than
 * from an entry of its own in the sidebar (`agentModelsNavigation` in `client/lib/navigation-transform.ts`). The page
 * is the plugin's; this only gives it the trail it is reached by, Agent settings then Models, so there is a way back.
 */
export default function AgentModelsPage(): ReactElement {
  const { t } = useTranslation();
  usePageBreadcrumb([
    { label: t('navigation.agentSettings'), to: '/agent-settings' },
    { label: t('navigation.models') },
  ]);
  return (
    // The plugin draws a service's status with its own badge and takes no option for its colour: on is its
    // `secondary` variant, a grey that reads as off. Here it is the green every "on" has in this application
    // (`StatusBadge`'s success tone), set from outside on the one badge of that variant in the table's rows; the
    // wrapper takes no box of its own (`contents`). Should the plugin colour it itself, this goes.
    // Its width too is set from outside: the plugin's page fills the page, and here it keeps to the column Agent
    // settings has, which it is opened from (`settingsPage` in `../settings-layout.ts`, written out because the
    // classes have to stand in the source for the plugin's own `section`).
    <div className='contents [&_td_.bg-secondary]:bg-(--status-success-background) [&_td_.bg-secondary]:text-(--status-success) [&>section]:mx-auto [&>section]:max-w-5xl'>
      <Suspense fallback={null}>
        <Models />
      </Suspense>
    </div>
  );
}
