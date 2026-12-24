// Ejected from @nocobase/app-plugin-approvals@3.0.0-beta.4: server/routes/center/comment-document.ts (sha256:07f5e72dbd24) units: approvalFlowsCommentDocument
// Application change: the applicant and the approvers are told of a comment (`approvalCommentNotices`). The plugin keeps
// a comment on the timeline only, and has no hook for one (.agents/rules/approvals.md).
import { Hono } from 'hono';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiValidator,
  defineApiRoutes,
  describeRoute,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';

import { noticeSafely } from '../../../../../support/inbox.js';
import { approvalCommentNotices } from '../../../../../support/inbox-senders.js';
import { approvalDocumentsToken } from '@nocobase/app-plugin-approvals/server/tokens';
import {
  approvalRouter,
  tags,
  viewerOf,
  CommentBody,
  DocumentParams,
  documentActionResponses,
  approvalRouteMiddleware,
  jsonLimit,
  requestIdOf,
  type RunDocumentAction,
} from '@nocobase/app-plugin-approvals/server/route-kit';

const approvalFlowsCommentDocument: AppApiRouteContribution<AppPluginApplication> =
  defineApiRoutes((app) => {
    const { container } = app;
    const { auth, authz, operation } = approvalRouteMiddleware(app);
    const documents = () => container.resolve(approvalDocumentsToken);
    const run: RunDocumentAction = (target, viewer, body) =>
      documents().comment(target, viewer, {
        requestId: requestIdOf(body),
        comment: body['comment'] as string,
        ...(typeof body['taskId'] === 'string'
          ? { taskId: body['taskId'] }
          : {}),
      });
    const router = approvalRouter();
    router.post(
      '/approvalFlows/documents/:id{[0-9]+}/comment',
      auth,
      authz,
      describeRoute({
        tags,
        ...operation('approvalFlowsCommentDocument'),
        summary: 'Comment on a document',
        description:
          'The applicant, an assignee or a copied person; writes the timeline only. Supply an assigned pending task ID to record a comment for that seat.',
        responses: documentActionResponses(app),
      }),
      jsonLimit,
      apiValidator('param', DocumentParams),
      apiValidator('json', CommentBody),
      async (c) => {
        const params = c.req.valid('param');
        const body = c.req.valid('json');
        const viewer = await viewerOf(c, app);
        const data = await run(params.id, viewer, body);
        await noticeSafely(
          container.resolve(databaseManagerToken).connection(),
          'approvalCommented',
          (savepoint) =>
            approvalCommentNotices(savepoint, {
              documentId: params.id,
              requestId: requestIdOf(body),
              actorId: viewer.id,
              content: body.comment,
            }),
        );
        return c.json({ data }, 200);
      },
    );
    return new Hono().route('/', router);
  });

export default approvalFlowsCommentDocument;
