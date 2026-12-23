import { approvalFunctionsToken } from '@nocobase/app-plugin-approvals/server';
import {
  approvalDefinitionsServiceToken,
  approvalManagementToken,
} from '@nocobase/app-plugin-approvals/server/tokens';
import { defineApprovalFunction } from '@nocobase/app-plugin-approvals/server';
import type { Application } from '@nocobase/app-server/application';
import { loggingToken } from '@nocobase/app-server/logging';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';
import { z } from 'zod';

import {
  APPROVAL_EVENTS,
  approvalTicket,
  openSupportApprovalOnce,
  recordApprovalOnTicket,
  activateNewestSupportApprovalImport,
} from '../support/approval-flow.js';

const actorIdOf = (actor: unknown): string | null =>
  actor && typeof actor === 'object' && 'id' in actor ? String(actor.id) : null;

/**
 * The functions the business approval's hooks call (`approvals/support-request/hooks/`), run inside the approval's
 * transaction: `support.approvalTicket` reads the ticket the approval is started on (who may name it is checked before, by the ejected create route), and
 * `support.recordApproval` writes what happened to the approval on that ticket's timeline.
 */
export default class ApprovalsProvider extends ServiceProvider<Application> {
  readonly name = 'app/approvals';

  // In `register()`, not `boot()`: `pnpm build` checks the hooks against the registered functions of an application it
  // never boots.
  override register(): void {
    const { container } = this.app;
    if (!container.has(approvalFunctionsToken)) return;
    const functions = container.resolve(approvalFunctionsToken);
    functions.register(
      defineApprovalFunction({
        name: 'support.approvalTicket',
        title: 'Read the ticket an approval is started on',
        readOnly: true,
        args: z.object({ refKey: z.string().nullable() }),
        result: z
          .object({
            number: z.number().int(),
            title: z.string(),
            merged: z.boolean(),
          })
          .nullable(),
        // Reads on the approval's transaction; who may name the ticket was checked before it (`assertApprovalTicket`).
        run: async (context, { refKey }) => {
          const ticket = await approvalTicket(context.transaction, refKey);
          return (
            ticket && {
              number: ticket.number,
              title: ticket.title,
              merged: ticket.merged,
            }
          );
        },
      }),
    );
    functions.register(
      defineApprovalFunction({
        name: 'support.recordApproval',
        title: 'Record an approval on its ticket',
        readOnly: false,
        args: z.object({
          refKey: z.string().nullable(),
          event: z.enum(
            Object.keys(APPROVAL_EVENTS) as [
              keyof typeof APPROVAL_EVENTS,
              ...(keyof typeof APPROVAL_EVENTS)[],
            ],
          ),
          documentId: z.string(),
          item: z.string().nullable(),
          amount: z.union([z.number(), z.string()]).nullable(),
          comment: z.string().nullable(),
          at: z.string(),
        }),
        result: z.object({ recorded: z.boolean() }),
        run: async (context, input) => ({
          recorded: await recordApprovalOnTicket(context.transaction, {
            ...input,
            actorId: actorIdOf(context.actor),
            at: new Date(input.at),
          }),
        }),
      }),
    );
  }

  /**
   * After every provider has started, so the plugin's startup import (in its `start`) has run, and before the sample
   * data the application builds after `ready`: uses the newest version imported from the repository, then opens the
   * business approval the first time only. A version that cannot be used (an invalid package, missing people) is logged
   * and the one in use stays, so startup goes on.
   */
  override async ready(): Promise<void> {
    const { container } = this.app;
    if (!container.has(approvalDefinitionsServiceToken)) return;
    if (container.has(approvalManagementToken)) {
      try {
        await activateNewestSupportApprovalImport(
          container.resolve(approvalManagementToken),
        );
      } catch (error) {
        container
          .resolve(loggingToken)
          .getLogger('approvals')
          .warn(
            { error: error instanceof Error ? error.message : String(error) },
            'The newest imported support approval version could not be used; the one in use stays.',
          );
      }
    }
    await openSupportApprovalOnce(
      container.resolve(databaseManagerToken).connection(),
      container.resolve(approvalDefinitionsServiceToken),
    );
  }
}
