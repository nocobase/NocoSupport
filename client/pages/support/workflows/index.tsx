import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import {
  matchPath,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
  useResolvedPath,
} from 'react-router';

import { WorkflowManagementLayout } from '#extensions/nocobase-workflow-management/layout';

/**
 * Route `/settings/workflows`: Workflow management, one header over the Definitions and Executions tabs, which are
 * its child routes (Lifecycle UI; Definitions the default). A definition's or an execution's own page replaces the
 * header and the tabs.
 */
export default function WorkflowsPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const own = useResolvedPath('.').pathname.replace(/\/$/u, '');
  if (matchPath({ path: own, end: true }, location.pathname))
    return (
      <Navigate
        replace
        to={{ pathname: 'definitions', search: location.search }}
      />
    );
  const rest = location.pathname.slice(own.length + 1).split('/');
  const tab = rest[0] === 'executions' ? 'executions' : 'definitions';
  const detail = rest.length > 1 && rest[1] !== '';
  return (
    <WorkflowManagementLayout
      title={t('workflows.title')}
      description={t('workflows.description')}
      labels={{
        definitions: t('workflows.tabs.definitions'),
        executions: t('workflows.tabs.executions'),
      }}
      tab={tab}
      onTabChange={(next) => void navigate(`${own}/${next}`)}
      detail={detail}
    >
      <Outlet />
    </WorkflowManagementLayout>
  );
}
