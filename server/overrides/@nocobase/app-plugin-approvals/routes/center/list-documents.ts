// Ejected from @nocobase/app-plugin-approvals@3.0.0-beta.4: server/routes/center/list-documents.ts (sha256:d26f256fd2af) units: approvalFlowsListDocuments
// Application change: by `refKey`, whoever views every document is not answered other people's drafts, which the plugin
// lists for them (.agents/rules/approvals.md).
import { Hono } from 'hono';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiValidator,
  defineApiRoutes,
  describeRoute,
  listResponse,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';

import { APPROVAL_STATES } from '../../../../../support/approvals.js';
import { approvalViewsToken } from '@nocobase/app-plugin-approvals/server/tokens';
import {
  approvalRouter,
  requireAction,
  tags,
  viewerOf,
  DocumentListQuery,
  DocumentSummarySchema,
  DocumentPageMeta,
  approvalRouteMiddleware,
  noStore,
} from '@nocobase/app-plugin-approvals/server/route-kit';

const approvalFlowsListDocuments: AppApiRouteContribution<AppPluginApplication> =
  defineApiRoutes((app) => {
    const { container } = app;
    const { auth, authz, operation } = approvalRouteMiddleware(app);
    const views = () => container.resolve(approvalViewsToken);
    const router = approvalRouter();
    router.get(
      '/approvalFlows/documents',
      auth,
      authz,
      noStore,
      async (c, next) => {
        if (c.req.query('mine') !== 'true' && !c.req.query('refKey'))
          await requireAction(c, 'approvalFlows.documents/view');
        await next();
      },
      describeRoute({
        tags,
        ...operation('approvalFlowsListDocuments'),
        summary: 'List documents',
        description:
          '`mine=true`: the documents I started, drafts included. With `refKey`, only matching documents the caller may see; whoever holds `approvalFlows.documents/view` gets no drafts, their own only when `draft` is the one status asked for. Otherwise needs `approvalFlows.documents/view`. Newest first.',
        responses: {
          200: listResponse(DocumentSummarySchema, DocumentPageMeta),
          ...apiErrorResponses,
        },
      }),
      apiValidator('query', DocumentListQuery),
      async (c) => {
        const query = c.req.valid('query');
        const viewer = await viewerOf(c, app, query.locale);
        let mine = query.mine === true;
        let status = query.status?.split(',').filter(Boolean);
        if (viewer.canView && query.refKey && !mine) {
          const submitted = (
            status?.length ? status : [...APPROVAL_STATES]
          ).filter((state) => state !== 'draft');
          // Drafts alone: the caller's own, as no statuses left would mean all of them.
          if (submitted.length) status = submitted;
          else mine = true;
        }
        return c.json(
          await views().documents(viewer, {
            mine,
            ...(query.refKey ? { refKey: query.refKey } : {}),
            page: query.page,
            pageSize: query.pageSize,
            ...(status ? { status } : {}),
            ...(query.approvalKey ? { approvalKey: query.approvalKey } : {}),
            ...(query.versionNo !== undefined
              ? { versionNo: query.versionNo }
              : {}),
            ...(query.q ? { q: query.q } : {}),
            ...(query.sort ? { sort: query.sort } : {}),
          }),
        );
      },
    );
    return new Hono().route('/', router);
  });

export default approvalFlowsListDocuments;
