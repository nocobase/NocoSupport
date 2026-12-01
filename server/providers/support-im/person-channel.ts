import { MessagingChannel } from '@nocobase/app-plugin-messaging/server';
import type { DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import { reopenUntil } from '../../lifecycles/tickets.js';
import { reopenWithinDays } from '../../support/tickets.js';
import { str, type ImLogger, type Row } from './values.js';

// A channel where one customer talks to you alone, with no group and no thread: the customer stands as the group. A message
// continues their open ticket, reopens a finished one within the reopen period, and past that opens a new one. These
// services do not keep files for long, so a customer's are stored as they arrive.

export abstract class PersonChannelService extends MessagingChannel {
  constructor(
    database: DatabaseManager,
    protected readonly lifecycle: () => LifecycleRuntime,
    logger: ImLogger,
  ) {
    super(database, logger);
  }

  // The customer is the conversation: their tickets go under the contact it is bound to.
  override readonly byPerson: boolean = false;

  protected defaultLocale(app: Row): string {
    return str(app.locale) || 'en-US';
  }

  /** The customer's current ticket, when there is one to continue; otherwise this message starts a new one. */
  protected override async rootOf(_app: Row, message: Row): Promise<string> {
    const thread = await this.root()
      .query.selectFrom('messagingThreads')
      .select(['subjectId', 'rootMessageId'])
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId)
      .where('chatId', '=', str(message.chatId))
      .orderBy('createdAt', 'desc')
      .limit(1)
      .executeTakeFirst();
    if (!thread) return str(message.messageId);
    const ticket = await this.root()
      .query.selectFrom('tickets')
      .selectAll()
      .where('id', '=', str(thread.subjectId))
      .executeTakeFirst();
    if (!ticket || ticket.mergedIntoId) return str(message.messageId);
    if (ticket.status !== 'done') return str(thread.rootMessageId);
    const until = reopenUntil(
      ticket.completedAt,
      await reopenWithinDays(this.lifecycle(), ticket),
    );
    return until !== null && new Date() <= until
      ? str(thread.rootMessageId)
      : str(message.messageId);
  }

  /** The contact is the sender here, so there is nobody else to name. */
  protected senderName(): Promise<string | null> {
    return Promise.resolve(null);
  }
}
