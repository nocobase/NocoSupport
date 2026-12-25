/**
 * The quality dataset's records of work that waits, failed or changed: approvals on a ticket of their own, requests from
 * the web form, a mailbox with its synchronization log, failed agent runs and a skill with two versions. None can reach
 * an outside service: the mailbox is off, its mail account is not active, holds no credential and names a server that
 * does not exist here; the agent runs have ended; and the skill is attached to nothing.
 */
import { randomUUID } from 'node:crypto';
import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { approvalDocumentsToken } from '@nocobase/app-plugin-approvals/server/tokens';
import { userAdministrationServiceToken } from '@nocobase/app-plugin-authentication';
import type { Application } from '@nocobase/app-server/application';
import { databaseManagerToken } from '@nocobase/db';
import { sortableId } from '../../support/ticket-rows.js';
import { approvalViewer, startSupportApproval } from '../approval.js';
import { marker, QUALITY_SEED } from './identities.js';

const DOCUMENT = '/api/approvalFlows/documents/{id}';
const TASK = '/api/approvalFlows/tasks/{taskId}';
/** The approvals, with the operation that ends or deletes one: each such operation has an approval of its own to reach. */
export const QUALITY_APPROVALS = [
  // The two that stay as they are: a draft its applicant edits, and a request waiting for a supervisor.
  { key: 'draft', submit: false },
  { key: 'pending', submit: true },
  { key: 'deletable', submit: false, operation: `DELETE ${DOCUMENT}` },
  { key: 'submittable', submit: false, operation: `POST ${DOCUMENT}/submit` },
  { key: 'withdrawable', submit: true, operation: `POST ${DOCUMENT}/withdraw` },
  { key: 'approvable', submit: true, operation: `POST ${TASK}/approve` },
  { key: 'rejectable', submit: true, operation: `POST ${TASK}/reject` },
  { key: 'returnable', submit: true, operation: `POST ${TASK}/return` },
] as const satisfies readonly {
  key: string;
  submit: boolean;
  operation?: string;
}[];
export type ApprovalKey = (typeof QUALITY_APPROVALS)[number]['key'];

/** `default` stays pending; the others are what ignoring and restoring a request reach. */
export const FORM_REQUEST_KEYS = [
  'default',
  'ignorable',
  'restorable',
] as const;
export type FormRequestKey = (typeof FORM_REQUEST_KEYS)[number];

/** `default` is read and edited; `spare` is what deleting a record reaches. */
export const RECORD_KEYS = ['default', 'spare'] as const;
export type RecordKey = (typeof RECORD_KEYS)[number];

export interface QualityMailbox {
  id: string;
  accountId: string;
  identityId: string;
  serviceUserId: string;
  /** Newest first. */
  syncRuns: { id: string; status: string }[];
}

export interface QualityWorkflowRecords {
  /** The ticket the approvals and the agent runs belong to. */
  ticket: string;
  /** Each approval, with the supervisor's own step on it once it is submitted. */
  approvals: Record<ApprovalKey, { id: string; taskId: string | null }>;
  formRequests: Record<FormRequestKey, string>;
  mailboxes: Record<RecordKey, QualityMailbox>;
  agentRuns: { id: string; capability: string; failureCode: string }[];
  skills: Record<RecordKey, string>;
}

const MINUTE = 60_000;

export async function workflowRecords(
  app: Application,
  input: {
    administrator: string;
    agent: string;
    supervisor: string;
    ticket: string;
    now: Date;
  },
): Promise<QualityWorkflowRecords> {
  const { container } = app;
  const database = container.resolve(databaseManagerToken);
  const before = (minutes: number) =>
    new Date(input.now.getTime() - minutes * MINUTE);

  const supervisor = await approvalViewer(app, input.supervisor);
  const approvals = {} as QualityWorkflowRecords['approvals'];
  for (const { key, submit } of QUALITY_APPROVALS) {
    const id = await startSupportApproval(app, {
      applicantId: input.agent,
      ticketId: input.ticket,
      description: marker('approval', key),
      submit,
    });
    const task = submit
      ? (
          await container
            .resolve(approvalDocumentsToken)
            .document(id, supervisor)
        ).myTasks[0]
      : undefined;
    if (submit && !task)
      throw new Error(`Quality test data gave ${key} no step to decide.`);
    approvals[key] = { id, taskId: task ? String(task.id) : null };
  }

  const formRequests = {
    default: randomUUID(),
    ignorable: randomUUID(),
    restorable: randomUUID(),
  };
  await database
    .query()
    .insertInto('supportFormRequests')
    .values(
      FORM_REQUEST_KEYS.map((key) => ({
        id: formRequests[key],
        name: 'Quality visitor',
        // No contact has the address, so the request waits for a person.
        email: `quality-visitor-${key}@example.test`,
        company: null,
        title: marker('formRequest', key),
        description:
          'A question from a visitor the installation does not know.',
        clientAddress: null,
        ...(key === 'restorable'
          ? {
              state: 'ignored',
              decidedById: input.agent,
              decidedAt: before(25),
            }
          : { state: 'pending', decidedById: null, decidedAt: null }),
        createdAt: before(30),
      })),
    )
    .execute();

  const accounts = container.resolve(userAdministrationServiceToken);
  const mailbox = async (key: RecordKey): Promise<QualityMailbox> => {
    const service = await accounts.createServiceAccount({
      name: marker('mailbox', key),
    });
    const ids = {
      id: randomUUID(),
      accountId: randomUUID(),
      identityId: randomUUID(),
      serviceUserId: service.id,
    };
    const address = `quality-mailbox-${key}@example.test`;
    const displayName = marker('mailbox', key);
    const created = { createdAt: before(120), updatedAt: before(120) };
    const syncRuns = [
      { id: randomUUID(), status: 'failed', at: before(10) },
      { id: randomUUID(), status: 'completed', at: before(60) },
    ];
    await database.transaction(async ({ query }) => {
      await query
        .insertInto('mailAccounts')
        .values({
          id: ids.accountId,
          userId: ids.serviceUserId,
          providerType: 'imap-smtp',
          providerName: 'quality-unavailable',
          address,
          displayName,
          credentialReference: 'unconfigured',
          scopes: [],
          status: 'disabled',
          ...created,
        })
        .execute();
      await query
        .insertInto('mailIdentities')
        .values({
          id: ids.identityId,
          accountId: ids.accountId,
          address,
          displayName,
          primaryForAccountId: ids.accountId,
          canSend: false,
        })
        .execute();
      await query
        .insertInto('supportMailboxes')
        .values({
          id: ids.id,
          serviceUserId: ids.serviceUserId,
          accountId: ids.accountId,
          identityId: ids.identityId,
          address,
          displayName,
          enabled: false,
          priority: 'normal',
          tagIds: [],
          ...created,
        })
        .execute();
      for (const { id, status, at } of syncRuns)
        await query
          .insertInto('mailSyncRuns')
          .values({
            id,
            accountId: ids.accountId,
            requestedBy: ids.serviceUserId,
            mode: 'incremental',
            phase: status === 'completed' ? 'completed' : 'preparing',
            status,
            // Only a pending or running run has one, which is what the synchronization job picks up.
            activeKey: null,
            policy: {},
            processedMessages: status === 'completed' ? 2 : 0,
            processedPages: status === 'completed' ? 1 : 0,
            historyComplete: status === 'completed',
            error:
              status === 'completed'
                ? null
                : {
                    code: 'MAIL_ACCOUNT_CREDENTIALS_INVALID',
                    category: 'authentication',
                    retryable: false,
                  },
            createdAt: at,
            updatedAt: at,
            completedAt: at,
          })
          .execute();
    });
    return {
      ...ids,
      syncRuns: syncRuns.map(({ id, status }) => ({ id, status })),
    };
  };
  const mailboxes = {
    default: await mailbox('default'),
    spare: await mailbox('spare'),
  };

  const agentRuns = [
    { id: sortableId(), capability: 'triage', failureCode: 'config' },
    { id: sortableId(), capability: 'investigation', failureCode: 'timeout' },
  ];
  await database
    .query()
    .insertInto('supportAgentRuns')
    .values(
      agentRuns.map(({ id, capability, failureCode }, index) => ({
        id,
        capability,
        ticketId: input.ticket,
        // Ended: the service takes up queued runs, and running ones whose lease is over.
        status: 'failed',
        settingVersion: 1,
        authorizedById: input.administrator,
        attempts: index === 0 ? 1 : 3,
        nextAttemptAt: before(20 - index),
        leaseUntil: null,
        failureCode,
        trigger: index === 0 ? 'ticketCreated' : 'person',
        createdAt: before(20 - index),
        startedAt: before(20 - index),
        finishedAt: before(19 - index),
      })),
    )
    .execute();

  const library = container.resolve(agentsToken).skills;
  const skill = async (key: RecordKey) => {
    const content = (step: string) =>
      [
        '---',
        `name: quality-${QUALITY_SEED}-${key}`,
        `description: ${marker('skill', key)}`,
        '---',
        '',
        step,
        '',
      ].join('\n');
    const created = await library.create(input.administrator, {
      content: content('Read the ticket before answering.'),
    });
    await library.save(created.id, input.administrator, {
      content: content('Read the ticket and its history before answering.'),
      files: [],
      note: 'Read the history too.',
      expectedRevision: created.version,
    });
    return created.id;
  };
  return {
    ticket: input.ticket,
    approvals,
    formRequests,
    mailboxes,
    agentRuns,
    skills: { default: await skill('default'), spare: await skill('spare') },
  };
}
