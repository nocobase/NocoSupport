// Giving an agent work on a ticket. The run is written in the transaction of the change that caused it, so it exists
// exactly when the change does, and it records whose setting started it: an agent never starts on its own authority.

import type { DatabaseConnection } from '@nocobase/db';

import { inboxRuntime } from './inbox.js';
import { readSetting } from './settings.js';
import { sortableId } from './ticket-rows.js';

export const AGENT_CAPABILITIES = ['triage'] as const;
export type AgentCapability = (typeof AGENT_CAPABILITIES)[number];

export const AGENT_RUN_STATUSES = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'skipped',
] as const;
export type AgentRunStatus = (typeof AGENT_RUN_STATUSES)[number];

/**
 * Queues the work a new ticket owes the agents, if they are on. Never fails the ticket: whatever goes wrong here is
 * contained in a savepoint and reported, because support must keep working without the agents.
 */
export async function queueTicketAgentRuns(
  connection: DatabaseConnection,
  ticketId: string,
  now: Date,
): Promise<void> {
  try {
    await connection.transaction(async (savepoint) => {
      const setting = await readSetting(savepoint, 'agent');
      if (!setting.values.enabled) return;
      await savepoint.query
        .insertInto('supportAgentRuns')
        .values({
          id: sortableId(),
          capability: 'triage' satisfies AgentCapability,
          ticketId,
          status: 'queued' satisfies AgentRunStatus,
          settingVersion: setting.version,
          authorizedById: setting.updatedById,
          attempts: 0,
          nextAttemptAt: now,
          createdAt: now,
        })
        .execute();
    });
  } catch (error) {
    inboxRuntime.current?.warn('Could not queue the agent run for a ticket.', {
      ticketId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
