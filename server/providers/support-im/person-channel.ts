import type { ServerFileRepositoryManager } from '@nocobase/app-plugin-file/server';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import { reopenUntil } from '../../lifecycles/tickets.js';
import {
  FILES_ACCESS_PATH,
  FILES_COLLECTION,
  FILES_DISK,
  uploadRefusal,
} from '../../support/files.js';
import { imCopy } from '../../support/im-outbox.js';
import { readSetting } from '../../support/settings.js';
import { reopenWithinDays } from '../../support/tickets.js';
import { ImChannelService, str, type ImLogger, type Row } from './service.js';

// A channel where one customer talks to you alone, with no group and no thread: the customer stands as the group. A message
// continues their open ticket, reopens a finished one within the reopen period, and past that opens a new one. These
// services do not keep files for long, so a customer's are stored as they arrive.

export abstract class PersonChannelService extends ImChannelService {
  constructor(
    database: DatabaseManager,
    protected readonly lifecycle: () => LifecycleRuntime,
    private readonly files: ServerFileRepositoryManager,
    logger: ImLogger,
  ) {
    super(database, lifecycle, logger);
  }

  // The customer is the conversation: their tickets go under the contact it is bound to.
  override readonly byPerson: boolean = false;

  protected override defaultLocale(app: Row): string {
    return str(app.locale) || 'en-US';
  }

  protected override unboundCopy(locale: unknown): string {
    return imCopy(locale, 'unboundPerson');
  }

  /** The customer's current ticket, when there is one to continue; otherwise this message starts a new one. */
  protected override async rootOf(_app: Row, message: Row): Promise<string> {
    const thread = await this.root()
      .query.selectFrom('supportImThreads')
      .select(['ticketId', 'rootMessageId'])
      .where('provider', '=', this.provider)
      .where('chatId', '=', str(message.chatId))
      .orderBy('createdAt', 'desc')
      .limit(1)
      .executeTakeFirst();
    if (!thread) return str(message.messageId);
    const ticket = await this.root()
      .query.selectFrom('tickets')
      .selectAll()
      .where('id', '=', str(thread.ticketId))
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

  protected override async storeFiles(
    connection: DatabaseConnection,
    app: Row,
    files: readonly File[],
    owner: { readonly type: 'ticket' | 'ticketEntry'; readonly id: string },
  ): Promise<void> {
    if (!files.length) return;
    const policy = (await readSetting(connection, 'uploads')).values;
    for (const file of files) {
      const repository = this.files.repository(FILES_COLLECTION, {
        transaction: connection,
        disk: FILES_DISK,
        accessPath: FILES_ACCESS_PATH,
        policy: {
          read: true,
          create: {
            scope: true,
            defaults: { uploadedById: str(app.serviceUserId) },
          },
          update: false,
          delete: false,
        },
      });
      const { record } = await repository.uploadOne({ file });
      const refusal = await uploadRefusal(record as unknown as Row, policy);
      if (refusal) throw new Error(refusal.reason);
      await connection.repository(FILES_COLLECTION).updateOne({
        filter: { id: record.id },
        values: {
          ownerType: owner.type,
          ownerId: owner.id,
          attachedAt: new Date(),
        },
      });
    }
  }
}
