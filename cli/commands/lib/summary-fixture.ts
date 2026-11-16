import { createDatabaseManager } from '@nocobase/db';
import sqlite from '@nocobase/db-sqlite';

import {
  conversationOf,
  summaryRequest,
  worthSummarizing,
} from '../../../server/providers/support-agents/summary.js';
import { CommandError } from '@nocobase/app-cli';

export interface SummaryFixture {
  title: string;
  description: string | null;
  conversation: {
    type: 'customerMessage' | 'reply' | 'note' | 'activity';
    content?: string;
    action?: string;
    changes?: { field: string; to: string }[];
  }[];
  taskNotes?: { taskId: string; content: string }[];
  approvals?: { id: string; decisionComment: string }[];
}

/** Exercise the actual summary prompt builder without inserting synthetic tickets into the application's database. */
export async function summaryFixtureRequest(
  skill: string,
  item: SummaryFixture,
) {
  const database = createDatabaseManager({
    connections: { main: sqlite({ filename: ':memory:' }) },
  });
  try {
    const connection = await database.connect();
    await connection.builder.createCollection('tickets', (table) => {
      table.string('id').primary();
      table.string('title');
      table.text('description', { nullable: true });
    });
    await connection.builder.createCollection('ticketEntries', (table) => {
      table.string('id').primary();
      table.string('ticketId');
      table.string('type');
      table.text('content', { nullable: true });
      table.string('action', { nullable: true });
      table.json('changes', { nullable: true });
    });
    await connection.builder.createCollection('taskEntries', (table) => {
      table.string('id').primary();
      table.string('taskId');
      table.text('content');
    });
    await connection.builder.createCollection('approvals', (table) => {
      table.string('id').primary();
      table.text('decisionComment');
    });
    await connection.query
      .insertInto('tickets')
      .values({
        id: 'ticket',
        title: item.title,
        description: item.description,
      })
      .execute();
    for (const [index, entry] of item.conversation.entries())
      await connection.query
        .insertInto('ticketEntries')
        .values({
          id: String(index).padStart(4, '0'),
          ticketId: 'ticket',
          type: entry.type,
          content: entry.content ?? null,
          action: entry.action ?? null,
          changes: entry.changes ? JSON.stringify(entry.changes) : null,
        })
        .execute();
    for (const [index, note] of (item.taskNotes ?? []).entries())
      await connection.query
        .insertInto('taskEntries')
        .values({ id: String(index).padStart(4, '0'), ...note })
        .execute();
    for (const approval of item.approvals ?? [])
      await connection.query.insertInto('approvals').values(approval).execute();
    if (
      !worthSummarizing(
        item.description,
        await conversationOf(connection, 'ticket'),
      )
    )
      throw new CommandError(
        'The summary fixture does not meet the product summary threshold.',
        { code: 'INVALID_EVAL_SET' },
      );
    const request = await summaryRequest(connection, 'ticket', skill);
    if (!request) throw new Error('The summary fixture ticket is missing.');
    return { system: request.system, prompt: request.prompt };
  } finally {
    await database.destroy();
  }
}
