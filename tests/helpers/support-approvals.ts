import { randomUUID } from 'node:crypto';

import { approvalFunctionsToken } from '@nocobase/app-plugin-approvals/server';
import { approvalDocumentsToken } from '@nocobase/app-plugin-approvals/server/tokens';
import type { Application } from '@nocobase/app-server/application';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import { databaseManagerToken } from '@nocobase/db';

import { ticketRefKeys } from '../../server/support/approval-ref.js';
import {
  demoApprovals,
  type DemoApprovalDocuments,
} from '../../server/support/demo/approvals.js';
import { readerAuthorization } from '../../server/support/reader-authorization.js';

/** The `refKey` the approvals plugin's documents name this ticket by (`ticket:<number>`). */
export async function ticketRef(
  app: Application,
  ticketId: string,
): Promise<string> {
  const refKeys = await ticketRefKeys(
    app.container.resolve(databaseManagerToken).connection(),
    [ticketId],
  );
  return refKeys.get(ticketId)!;
}

/**
 * The business approval (`approvals/support-request/`) through the approvals plugin's own services, as its people:
 * started on a ticket by an applicant, decided by a supervisor, withdrawn by its applicant. Each step is dated now.
 */
export function supportApprovals(app: Application) {
  const service = demoApprovals(
    app.container.resolve(databaseManagerToken),
    app.container.resolve(approvalDocumentsToken) as DemoApprovalDocuments,
    async (userId) => ({
      id: userId,
      authorization: await readerAuthorization(
        app.container.resolve(authorizationToken),
        userId,
      ),
    }),
  );
  return {
    start: (input: {
      readonly ticketId: string;
      readonly applicantId: string;
      readonly item?: string;
      readonly amount?: number | null;
      readonly description?: string;
      readonly submit?: boolean;
    }) =>
      service.start(
        {
          ticketId: input.ticketId,
          applicantId: input.applicantId,
          item: input.item ?? 'refund',
          amount: input.amount ?? null,
          description: input.description ?? 'Refund request',
          submit: input.submit ?? true,
        },
        new Date(),
      ),
    decide: (
      documentId: string,
      ticketId: string,
      approverId: string,
      decision: 'approve' | 'reject',
      comment: string | null = null,
    ) =>
      service.decide(
        documentId,
        ticketId,
        approverId,
        decision,
        comment,
        new Date(),
      ),
    withdraw: (documentId: string, ticketId: string, applicantId: string) =>
      service.withdraw(documentId, ticketId, applicantId, new Date()),
  };
}

/** Calls one of the functions the package's hooks call, as the plugin does inside an approval. */
export async function callApprovalFunction(
  app: Application,
  name: string,
  actorId: string,
  args: unknown,
) {
  const fn = app.container.resolve(approvalFunctionsToken).get(name);
  if (!fn) throw new Error(`${name} is not registered.`);
  const connection = app.container.resolve(databaseManagerToken).connection();
  // On SQLite the one connection is the transaction, so the function runs on it directly.
  return (async () =>
    fn.invoke(
      {
        delivery: 'sync',
        db: connection,
        transaction: connection,
        container: app.container,
        actor: { id: actorId } as never,
        idempotencyKey: randomUUID(),
        signal: new AbortController().signal,
        afterCommit: () => {},
        setRefKey: async () => {},
      },
      args,
    ))();
}
