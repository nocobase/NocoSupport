// The demo dataset's approvals: documents of the approvals plugin's business approval (`approvals/support-request/`),
// started, decided and withdrawn through the plugin's own services as the people of the story, so its hooks write the
// ticket timeline as they do for anyone. The plugin keeps its own time, so each step's rows are moved back to when the
// story says it happened. Removal deletes the documents from the plugin's tables, which have no service for deleting
// a submitted document (`clear.ts`).

import { randomUUID } from 'node:crypto';

import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';

import { APPROVAL_EVENTS, SUPPORT_APPROVAL_KEY } from '../approval-flow.js';
import { ticketRefKeys } from '../approval-ref.js';
import { chunks } from './records.js';

/**
 * Who acts on a demo approval. The authorization is resolved before the plugin's transaction opens, so the hooks read
 * the ticket under it without a second connection, which SQLite's single connection would wait on until the hook times
 * out.
 */
export interface DemoApprovalViewer {
  readonly id: string;
  readonly authorization?: unknown;
}

export type DemoApprovalViewerOf = (
  userId: string,
) => Promise<DemoApprovalViewer>;

/** What the demo needs of the plugin's documents service (`approvalDocumentsToken`). */
export interface DemoApprovalDocuments {
  create(
    key: string,
    viewer: DemoApprovalViewer,
    input: {
      readonly values: Readonly<Record<string, unknown>>;
      readonly submit: boolean;
      readonly refKey?: string;
      readonly requestId: string;
    },
  ): Promise<{ readonly id: string }>;
  document(
    id: string,
    viewer: DemoApprovalViewer,
  ): Promise<{
    readonly run: { readonly revision: number } | null;
    readonly myTasks: readonly {
      readonly id: string;
      readonly allowed?: readonly string[];
    }[];
  }>;
  act(
    taskId: string,
    action: string,
    viewer: DemoApprovalViewer,
    input: {
      readonly requestId: string;
      readonly revision?: number;
      readonly comment?: string | null;
    },
  ): Promise<unknown>;
  withdraw(
    documentId: string,
    viewer: DemoApprovalViewer,
    requestId: string,
  ): Promise<unknown>;
  cancel(
    documentId: string,
    viewer: DemoApprovalViewer,
    requestId: string,
  ): Promise<unknown>;
}

export interface DemoApprovalInput {
  readonly ticketId: string;
  readonly applicantId: string;
  readonly item: string;
  readonly amount: number | null;
  readonly description: string;
  readonly submit: boolean;
}

const APPROVAL_ACTIONS = [...new Set(Object.values(APPROVAL_EVENTS))];

/**
 * The plugin's tables a document's rows live in, by how they reach the document: its own row, its runs, and what
 * hangs off a run. Removal deletes them in this order, last first.
 */
export async function approvalDocumentRows(
  connection: DatabaseConnection,
  documentIds: readonly string[],
): Promise<{ runs: string[]; tasks: string[] }> {
  const runs: string[] = [];
  const tasks: string[] = [];
  for (const part of chunks(documentIds)) {
    for (const row of await connection.query
      .selectFrom('approvalFlowRuns')
      .select('id')
      .where('documentId', 'in', part)
      .execute())
      runs.push(String(row.id));
  }
  for (const part of chunks(runs)) {
    for (const row of await connection.query
      .selectFrom('approvalFlowTasks')
      .select('id')
      .where('runId', 'in', part)
      .execute())
      tasks.push(String(row.id));
  }
  return { runs, tasks };
}

/** Deletes demo documents and everything the plugin keeps of them. */
export async function deleteApprovalDocuments(
  connection: DatabaseConnection,
  documentIds: readonly string[],
): Promise<void> {
  if (!documentIds.length) return;
  const { runs } = await approvalDocumentRows(connection, documentIds);
  const del = async (table: string, column: string, ids: readonly string[]) => {
    for (const part of chunks(ids))
      await connection.query
        .deleteFrom(table)
        .where(column, 'in', part)
        .execute();
  };
  for (const table of [
    'approvalFlowEvents',
    'approvalFlowTasks',
    'approvalFlowNodeRuns',
    'approvalFlowRequests',
  ])
    await del(table, 'runId', runs);
  await del('approvalFlowRuns', 'id', runs);
  for (const table of ['approvalFlowEffectRuns', 'approvalFlowTransitions'])
    await del(table, 'recordId', documentIds);
  await del('approvalFlowAttachments', 'documentId', documentIds);
  await del('approvalFlowDocuments', 'id', documentIds);
}

/**
 * Moves what one step of a document wrote since `since` back to `at`: the document, its runs and tasks, the events,
 * the lifecycle transitions, and the entries the hooks wrote on its ticket. The ticket's own `updatedAt` never moves
 * back past a later change.
 */
async function backdate(
  database: DatabaseManager,
  documentId: string,
  ticketId: string,
  since: Date,
  at: Date,
): Promise<void> {
  await database.transaction(async (connection) => {
    const { runs, tasks } = await approvalDocumentRows(connection, [
      documentId,
    ]);
    const move = async (
      table: string,
      column: string,
      ids: readonly string[],
      fields: readonly string[],
    ) => {
      for (const field of fields)
        for (const part of chunks(ids))
          await connection.query
            .updateTable(table)
            .set({ [field]: at })
            .where(column, 'in', part)
            .where(field, '>=', since)
            .execute();
    };
    await move(
      'approvalFlowDocuments',
      'id',
      [documentId],
      ['createdAt', 'updatedAt', 'statusChangedAt'],
    );
    await move('approvalFlowRuns', 'id', runs, ['startedAt', 'endedAt']);
    await move('approvalFlowNodeRuns', 'runId', runs, ['startedAt', 'endedAt']);
    await move('approvalFlowTasks', 'id', tasks, [
      'createdAt',
      'updatedAt',
      'workStartedAt',
      'actedAt',
    ]);
    await move('approvalFlowEvents', 'runId', runs, ['at']);
    await move('approvalFlowTransitions', 'recordId', [documentId], ['at']);
    await connection.query
      .updateTable('ticketEntries')
      .set({ at })
      .where('ticketId', '=', ticketId)
      .where('action', 'in', APPROVAL_ACTIONS)
      .where('at', '>=', since)
      .execute();
    await connection.query
      .updateTable('tickets')
      .set({ updatedAt: at })
      .where('id', '=', ticketId)
      .where('updatedAt', '>=', since)
      .execute();
  });
}

/** The demo's way to start and settle approvals, dated by the story. */
export function demoApprovals(
  database: DatabaseManager,
  documents: DemoApprovalDocuments,
  viewerOf: DemoApprovalViewerOf = (id) => Promise.resolve({ id }),
) {
  const step = async <T>(
    documentId: string | null,
    ticketId: string,
    at: Date,
    run: () => Promise<T>,
    idOf: (result: T) => string = () => documentId!,
  ): Promise<T> => {
    // A second back, as some databases keep whole seconds.
    const since = new Date(Date.now() - 1000);
    const result = await run();
    await backdate(database, idOf(result), ticketId, since, at);
    return result;
  };
  return {
    /** Starts a document on a ticket as its applicant: a draft, or submitted at once. Answers its id. */
    async start(input: DemoApprovalInput, at: Date): Promise<string> {
      const applicant = await viewerOf(input.applicantId);
      const refKey = (
        await ticketRefKeys(database.connection(), [input.ticketId])
      ).get(input.ticketId);
      const document = await step(
        null,
        input.ticketId,
        at,
        () =>
          documents.create(SUPPORT_APPROVAL_KEY, applicant, {
            values: {
              item: input.item,
              amount: input.amount,
              description: input.description,
            },
            submit: input.submit,
            refKey,
            requestId: randomUUID(),
          }),
        (created) => created.id,
      );
      return document.id;
    },
    /** Approves or rejects as one of the approvers, with the story's comment. */
    async decide(
      documentId: string,
      ticketId: string,
      approverId: string,
      decision: 'approve' | 'reject',
      comment: string | null,
      at: Date,
    ): Promise<void> {
      const viewer = await viewerOf(approverId);
      const document = await documents.document(documentId, viewer);
      const task = document.myTasks.find((candidate) =>
        candidate.allowed?.includes(decision),
      );
      if (!task)
        throw new Error(
          `Demo approval ${documentId} has no task its approver may ${decision}.`,
        );
      await step(documentId, ticketId, at, () =>
        documents.act(task.id, decision, viewer, {
          requestId: randomUUID(),
          revision: document.run?.revision,
          comment,
        }),
      );
    },
    /** Withdraws and cancels as its applicant: withdrawing alone hands it back to change and submit again. */
    async withdraw(
      documentId: string,
      ticketId: string,
      applicantId: string,
      at: Date,
    ): Promise<void> {
      const applicant = await viewerOf(applicantId);
      await step(documentId, ticketId, at, () =>
        documents.withdraw(documentId, applicant, randomUUID()),
      );
      await step(documentId, ticketId, at, () =>
        documents.cancel(documentId, applicant, randomUUID()),
      );
    },
  };
}
export type DemoApprovals = ReturnType<typeof demoApprovals>;
