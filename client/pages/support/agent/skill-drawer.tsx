import { skillsRoute } from '@nocobase/app-plugin-agents/client/routes';
import { PageBreadcrumbProvider } from '@nocobase/app-client';
import { RouteChildPageHostContext } from '@nocobase/app-client/route-containers';
import { useTranslation } from '@nocobase/i18n/client';
import { lazy, Suspense, type ReactElement } from 'react';
import { useParams } from 'react-router';

import { RouteDrawer } from '#components/route-drawer';

// The Agents plugin's skill page, loaded as its own route loads it (with the plugin's query cache and translations).
const SkillPage = lazy(() => {
  const detail = skillsRoute.children?.find(
    (child) => child.name === 'skills-detail',
  );
  if (!detail?.componentLoader)
    throw new Error('The Agents plugin has no skill page.');
  return detail.componentLoader();
});

// The page's `RouteChildPage` renders its content into a host instead of covering the content area, as it does in a
// layer the application opened; here the host is this drawer, so there is nothing to configure.
const IN_DRAWER = { configure: () => undefined };

/**
 * Route `skills/:skillId` under Agent settings, the Evaluations page and an eval set: a skill a capability follows or a
 * set evaluates, in a drawer over where it was opened, as the skill library shows it, with a way to open that page in
 * full. The page declares its own trail, which stays inside the drawer rather than renaming the page beneath.
 */
export default function SkillDrawer(): ReactElement {
  const { t } = useTranslation();
  const { skillId = '' } = useParams();
  return (
    <RouteDrawer
      className='sm:max-w-5xl'
      title={t('agentEvals.skill')}
      pageTo={`/settings/skills/${encodeURIComponent(skillId)}`}
      asPage
    >
      <div className='lg:-mx-8 lg:h-full lg:overflow-y-auto lg:px-8 lg:[scrollbar-gutter:stable_both-edges] [&>section]:px-0 [&>section]:pt-3.5 sm:[&>section]:px-0 sm:[&>section]:pt-3.5 md:[&>section]:px-0 md:[&>section]:pt-3.5 [&>section>header]:pr-13 sm:[&>section>header]:items-start [&>section>header>div:last-child]:flex-wrap'>
        <PageBreadcrumbProvider>
          <RouteChildPageHostContext.Provider value={IN_DRAWER}>
            <Suspense fallback={null}>
              <SkillPage />
            </Suspense>
          </RouteChildPageHostContext.Provider>
        </PageBreadcrumbProvider>
      </div>
    </RouteDrawer>
  );
}
