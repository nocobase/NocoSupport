// Ejected from @nocobase/app-plugin-approvals@3.0.0-beta.1: server/routes/center/create-document.ts (sha256:06cb00866214) units: approvalFlowsCreateDocument
// Application change: a document's `refKey` must name a ticket the creator may handle and that was not merged
// (`assertApprovalTicket`). The plugin has no guard before its transaction, and the `beforeStart` hook cannot read the
// grants inside it on SQLite, whose one connection the transaction holds (.agents/rules/approvals.md).
import { Hono } from 'hono';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { approvalDocumentsToken } from '@nocobase/app-plugin-approvals/server/tokens';
import { databaseManagerToken } from '@nocobase/db';

import { assertApprovalTicket } from '../../../../../support/approval-flow.js';
import {
  approvalRouter,
  centerSchemas,
  tags,
  viewerOf,
  CreateDocumentBody,
  KeyParams,
  approvalRouteMiddleware,
  jsonLimit,
  PARTICIPANTS,
  precondition,
  changed,
} from '@nocobase/app-plugin-approvals/server/route-kit';

const approvalFlowsCreateDocument: AppApiRouteContribution<AppPluginApplication> =
  defineApiRoutes((app) => {
    const { container } = app;
    const { auth, authz, operation } = approvalRouteMiddleware(app);
    const documents = () => container.resolve(approvalDocumentsToken);
    const { DocumentSchema } = centerSchemas(app);
    const router = approvalRouter();
    router.post(
      '/approvalFlows/:key/documents',
      auth,
      authz,
      describeRoute({
        tags,
        ...operation('approvalFlowsCreateDocument'),
        summary: 'Start a document',
        description: `${PARTICIPANTS} \`submit: false\` keeps a draft (when the approval allows drafts); \`true\` creates and submits it in one transaction. Reuse the same requestId only with identical values, reference, version, revision and action. A retry returns the current authorized document.`,
        responses: {
          201: dataResponse(DocumentSchema),
          ...apiErrorResponses,
          ...precondition(
            'The approval is disabled (`APPROVAL_DISABLED`), keeps no drafts (`ACTION_NOT_ALLOWED`), or a field cannot be written or is missing (`FIELD_NOT_WRITABLE`, `FIELD_REQUIRED`).',
          ),
          ...changed,
        },
      }),
      jsonLimit,
      apiValidator('param', KeyParams),
      apiValidator('json', CreateDocumentBody),
      async (c) => {
        const body = c.req.valid('json');
        await assertApprovalTicket(
          container.resolve(databaseManagerToken),
          c.get('authz'),
          body.refKey,
        );
        const data = await documents().create(
          c.req.valid('param').key,
          await viewerOf(c, app),
          body,
        );
        return c.json({ data }, 201);
      },
    );
    return new Hono().route('/', router);
  });

export default approvalFlowsCreateDocument;
