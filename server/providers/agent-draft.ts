import type { DatabaseManager } from '@nocobase/db';
import { z } from 'zod';
import type { Citation } from '../routes/support/agent-context.js';
import {
  AGENT_RUN_STATUSES,
  HELD_REASONS,
  heldByItsWords,
} from '../support/agent-runs.js';
import { str } from '../support/records.js';
import { toDate } from '../support/ticket-rows.js';
import { agentRunResult } from './support-agents/service.js';

export const draftView = async (
  root: () => ReturnType<DatabaseManager['connection']>,
  ticketId: string,
  runId: string,
) => {
  const run = await root()
    .query.selectFrom('supportAgentRuns')
    .leftJoin('user', 'user.id', 'supportAgentRuns.authorizedById')
    .select([
      'supportAgentRuns.id as id',
      'supportAgentRuns.result as result',
      'supportAgentRuns.status as status',
      'supportAgentRuns.failureCode as failureCode',
      'supportAgentRuns.finishedAt as finishedAt',
      'supportAgentRuns.sourceEntryId as sourceEntryId',
      'supportAgentRuns.trigger as trigger',
      'supportAgentRuns.authorizedById as authorizedById',
      'supportAgentRuns.capability as capability',
    ])
    .select('user.name as authorizedByName')
    .where('supportAgentRuns.id', '=', runId)
    .where('ticketId', '=', ticketId)
    .where('capability', 'in', ['draft', 'reply'])
    .executeTakeFirst();
  if (!run) return null;
  const result = agentRunResult(run.result);
  const task =
    run.capability === 'draft' && typeof result?.taskId === 'string'
      ? await root()
          .query.selectFrom('tasks')
          .select('title')
          .where('id', '=', result.taskId)
          .executeTakeFirst()
      : undefined;
  // The approvals plugin's document the follow-up reports on; its id is its number. A run from before the plugin names
  // an approval that is gone (not a number), and reads as none.
  const approval =
    run.capability === 'draft' &&
    typeof result?.approvalId === 'string' &&
    /^\d{1,18}$/u.test(result.approvalId)
      ? await root()
          .query.selectFrom('approvalFlowDocuments')
          .select(['id as number', 'status'])
          .where('id', '=', result.approvalId)
          .where('status', 'in', ['approved', 'rejected'])
          .executeTakeFirst()
      : undefined;
  const latest = await root()
    .query.selectFrom('ticketEntries')
    .select('id')
    .where('ticketId', '=', ticketId)
    .where('type', '=', 'customerMessage')
    .orderBy('id', 'desc')
    .limit(1)
    .executeTakeFirst();
  const heldReason = () =>
    run.capability !== 'reply' || !result
      ? null
      : (HELD_REASONS as readonly unknown[]).includes(result.held)
        ? (result.held as (typeof HELD_REASONS)[number])
        : result.mode === 'suggest' && !('held' in result)
          ? heldByItsWords(
              {
                text: str(result.text),
                answerable: result.answerable === true,
                citations: Array.isArray(result.citations)
                  ? result.citations
                  : [],
                courtesy: result.courtesy === true,
                asks: result.asks === true,
                handoff: result.handoff ?? null,
              },
              false,
            )
          : null;
  const content = () =>
    result
      ? {
          text: str(result.text),
          answerable: result.answerable === true,
          courtesy: result.courtesy === true,
          asks: result.asks === true,
          gap: str(result.gap) || null,
          citations: (result.citations ?? []) as z.infer<typeof Citation>[],
          ...(result.basis &&
          typeof (result.basis as Record<string, unknown>)
            .investigationRunId === 'string'
            ? {
                basis: {
                  investigationRunId: str(
                    (result.basis as Record<string, unknown>)
                      .investigationRunId,
                  ),
                  at: str((result.basis as Record<string, unknown>).at) || null,
                },
              }
            : {}),
          ...(Array.isArray(result.solvedBefore) && result.solvedBefore.length
            ? {
                solvedBefore: (
                  result.solvedBefore as readonly Record<string, unknown>[]
                ).map((one) => ({
                  id: str(one.id),
                  number: Number(one.number),
                })),
              }
            : {}),
        }
      : null;
  return {
    id: str(run.id),
    trigger: str(run.trigger) || null,
    authorizedBy: run.authorizedById
      ? { id: str(run.authorizedById), name: str(run.authorizedByName) }
      : null,
    // A draft written on what was settled, rather than asked for, is a follow-up: the reply box names the task or
    // the approval it reports on.
    kind:
      run.capability === 'reply'
        ? ('reply' as const)
        : task || approval
          ? ('followUp' as const)
          : ('draft' as const),
    // The customer agent's level when it prepared this, which its draft's heading says: on trial, or held back
    // while it may send.
    level:
      run.capability === 'reply' &&
      (result?.mode === 'suggest' || result?.mode === 'auto')
        ? result.mode
        : null,
    // A run from before it recorded the reason on trial is read by the same rule, as the migration read its draft.
    held: heldReason(),
    taskTitle: task ? str(task.title) : null,
    approval: approval
      ? {
          number: Number(approval.number),
          status: str(approval.status) as 'approved' | 'rejected',
        }
      : null,
    status: run.status as (typeof AGENT_RUN_STATUSES)[number],
    failureCode: str(run.failureCode) || null,
    finishedAt: toDate(run.finishedAt)?.toISOString() ?? null,
    // The customer said more after it was written, so it answers the wrong thing.
    stale:
      run.status === 'succeeded' && str(latest?.id) !== str(run.sourceEntryId),
    draft: content(),
  };
};
