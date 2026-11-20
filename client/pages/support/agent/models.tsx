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
    <Suspense fallback={null}>
      <Models />
    </Suspense>
  );
}
