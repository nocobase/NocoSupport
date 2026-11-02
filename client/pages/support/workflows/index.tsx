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
 * Route `/settings/workflows`: Workflow management, one header over the Presets, Definitions and Executions tabs,
 * which are its child routes (Lifecycle UI; Presets first and the default, preset workflows design §1 W1). A definition's or an execution's own page replaces the header and the tabs.
 */
export default function WorkflowsPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const own = useResolvedPath('.').pathname.replace(/\/$/u, '');
  if (matchPath({ path: own, end: true }, location.pathname))
    return (
      <Navigate replace to={{ pathname: 'presets', search: location.search }} />
    );
  const rest = location.pathname.slice(own.length + 1).split('/');
  const tab =
    rest[0] === 'executions'
      ? 'executions'
      : rest[0] === 'presets'
        ? 'presets'
        : 'definitions';
  // Edit reminder settings opens over the Presets tab, not as a detail: the header and the tabs stay (design §2).
  const detail =
    rest.length > 1 &&
    rest[1] !== '' &&
    !(rest[0] === 'presets' && rest[1] === 'reminders');
  return (
    <WorkflowManagementLayout
      title={t('workflows.title')}
      description={t('workflows.description')}
      labels={{
        presets: t('workflows.tabs.presets'),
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
