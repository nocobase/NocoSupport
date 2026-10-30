import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import {
  matchPath,
  Navigate,
  Outlet,
  useLocation,
  useResolvedPath,
} from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Alert, AlertDescription } from '#components/ui/alert';

import { TableSkeleton } from '../skeletons.js';
import { useApprovalPermissions } from './permissions.js';

/**
 * Route `/approvals`: the views are its child routes (`/approvals/:view`, design §3.2). Its own URL goes to the first
 * view the viewer may open, keeping the query. With the page but none of `decide`, `create` or `view`, it says so
 * instead of showing an empty page, and asks for nothing (design §3.2, D27).
 */
export default function ApprovalsPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const own = useResolvedPath('.');
  const { views, pending } = useApprovalPermissions();
  const atRoot = Boolean(
    matchPath({ path: own.pathname, end: true }, location.pathname),
  );
  if (pending)
    return (
      <PageContainer>
        <PageHeader
          title={t('approvals.title')}
          description={t('approvals.description')}
        />
        <TableSkeleton />
      </PageContainer>
    );
  const first = views[0];
  if (!first)
    return (
      <PageContainer>
        <PageHeader
          title={t('approvals.title')}
          description={t('approvals.description')}
        />
        <Alert>
          <AlertDescription>{t('approvals.empty.noView')}</AlertDescription>
        </Alert>
      </PageContainer>
    );
  if (atRoot)
    return (
      <Navigate replace to={{ pathname: first, search: location.search }} />
    );
  return <Outlet />;
}
