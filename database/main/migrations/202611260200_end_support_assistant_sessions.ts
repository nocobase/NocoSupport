import { defineMigration } from '@nocobase/db';

// A person may have several conversations with the assistant on a ticket and switch between them: each is named by its
// first question (`title`) and the one used last (`lastUsedAt`) opens first. So the unique pair goes, an index over it
// staying for the lookups.
export default defineMigration({
  name: '202611260200_end_support_assistant_sessions',
  async up({ builder }) {
    await builder.alterCollection('supportAssistantSessions', (c) => {
      c.string('title', { length: 200, nullable: true });
      c.datetimeTz('lastUsedAt', { nullable: true });
    });
    await builder.alterCollection('supportAssistantSessions', (c) => {
      // unique() made a constraint, which PostgreSQL will not drop as an index; where the constraint is an
      // index (SQLite, MySQL) this drops the index.
      c.dropConstraint('uq_support_assistant_sessions_ticket_user');
    });
    await builder.alterCollection('supportAssistantSessions', (c) => {
      c.index(['ticketId', 'userId'], {
        name: 'ix_support_assistant_sessions_ticket_user',
      });
    });
  },
  async down({ builder, query }) {
    // One conversation each again: each person keeps the one they used last on a ticket.
    const rows = (await query
      .selectFrom('supportAssistantSessions')
      .select(['id', 'ticketId', 'userId', 'lastUsedAt', 'createdAt'])
      .execute()) as {
      id: string;
      ticketId: string;
      userId: string;
      lastUsedAt: Date | string | null;
      createdAt: Date | string;
    }[];
    const time = (row: (typeof rows)[number]) =>
      new Date(row.lastUsedAt ?? row.createdAt).getTime();
    const kept = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      const key = `${row.ticketId}\u0000${row.userId}`;
      const known = kept.get(key);
      if (!known || time(row) > time(known)) kept.set(key, row);
    }
    const keep = new Set([...kept.values()].map((row) => row.id));
    const drop = rows.filter((row) => !keep.has(row.id)).map((row) => row.id);
    if (drop.length)
      await query
        .deleteFrom('supportAssistantSessions')
        .where('id', 'in', drop)
        .execute();
    await builder.alterCollection('supportAssistantSessions', (c) => {
      c.dropIndex('ix_support_assistant_sessions_ticket_user');
    });
    await builder.alterCollection('supportAssistantSessions', (c) => {
      c.unique(['ticketId', 'userId'], {
        name: 'uq_support_assistant_sessions_ticket_user',
      });
    });
    await builder.alterCollection('supportAssistantSessions', (c) => {
      c.dropField('lastUsedAt');
    });
    await builder.alterCollection('supportAssistantSessions', (c) => {
      c.dropField('title');
    });
  },
});
