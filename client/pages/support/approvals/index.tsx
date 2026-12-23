import type { ReactElement } from 'react';
import {
  matchPath,
  Navigate,
  Outlet,
  useLocation,
  useResolvedPath,
} from 'react-router';

import { PageContainer } from '#components/page-container';

import { TableSkeleton } from '../skeletons.js';
import { useDefaultView } from './default-view.js';

/**
 * Route `/approvals`: the views are its child routes (`/approvals/:view`). Its own URL goes to the view the viewer has
 * something in (`useDefaultView`), keeping the query.
 */
export default function ApprovalsPage(): ReactElement {
  const location = useLocation();
  const own = useResolvedPath('.');
  const atRoot = Boolean(
    matchPath({ path: own.pathname, end: true }, location.pathname),
  );
  const view = useDefaultView(atRoot);
  if (!atRoot) return <Outlet />;
  if (!view)
    return (
      <PageContainer>
        <TableSkeleton />
      </PageContainer>
    );
  return <Navigate replace to={{ pathname: view, search: location.search }} />;
}
