import { randomUUID } from 'node:crypto';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import { approvalDocumentsToken } from '@nocobase/app-plugin-approvals/server/tokens';
import type { Application } from '@nocobase/app-server/application';
import { databaseManagerToken } from '@nocobase/db';
import { SUPPORT_APPROVAL_KEY } from '../support/approval-flow.js';
import { ticketRefKeys } from '../support/approval-ref.js';
import { readerAuthorization } from '../support/reader-authorization.js';

/** A person acting on an approval, their grants read before the plugin's transaction takes SQLite's one connection. */
export async function approvalViewer(app: Application, userId: string) {
  return {
    id: userId,
    authorization: await readerAuthorization(
      app.container.resolve(authorizationToken),
      userId,
    ),
  };
}

/**
 * Starts a support approval on a ticket through the approvals plugin, as the ticket page does, and answers its id. The
 * person needs a role the approval's flow lets start one, and submitting it needs a supervisor to decide it.
 */
export async function startSupportApproval(
  app: Application,
  input: {
    applicantId: string;
    ticketId: string;
    description: string;
    submit: boolean;
  },
): Promise<string> {
  const { container } = app;
  const refKey = (
    await ticketRefKeys(container.resolve(databaseManagerToken).connection(), [
      input.ticketId,
    ])
  ).get(input.ticketId);
  if (!refKey) throw new Error('Test data has no ticket for its approval.');
  const document = await container
    .resolve(approvalDocumentsToken)
    .create(
      SUPPORT_APPROVAL_KEY,
      await approvalViewer(app, input.applicantId),
      {
        values: {
          item: 'extendService',
          amount: 100,
          description: input.description,
        },
        submit: input.submit,
        refKey,
        requestId: randomUUID(),
      },
    );
  return String(document.id);
}
