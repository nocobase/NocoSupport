import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// How incoming mail went into its ticket, so the processed list can say: whether it opened a ticket or was added to
// one, when, and who turned it into a ticket by hand (nobody when it went in on its own). Mail processed before this
// is given what the tickets still tell, whether it opened its ticket and when it was recorded; who claimed it was not
// kept, so that stays empty.
const migration: MigrationDefinition = defineMigration({
  name: '202611080020_add_support_mail_processing',
  async up({ builder, query }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.string('outcome', { length: 16, nullable: true });
      c.datetimeTz('processedAt', { nullable: true });
      c.string('processedById', { length: 64, nullable: true });
    });
    const rows = await query
      .selectFrom('supportMailMessages')
      .select(['id', 'ticketId', 'entryId', 'createdAt'])
      .where('state', '=', 'processed')
      .execute();
    for (const row of rows) {
      if (!row.ticketId || !row.entryId) continue;
      // The ticket's first message is the mail that opened it.
      const first = await query
        .selectFrom('ticketEntries')
        .select(['id'])
        .where('ticketId', '=', row.ticketId)
        .where('type', '!=', 'activity')
        .orderBy('at', 'asc')
        .orderBy('id', 'asc')
        .executeTakeFirst();
      await query
        .updateTable('supportMailMessages')
        .set({
          outcome: first?.id === row.entryId ? 'created' : 'added',
          processedAt: row.createdAt,
        })
        .where('id', '=', row.id)
        .execute();
    }
  },
  async down({ builder }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.dropField('outcome');
      c.dropField('processedAt');
      c.dropField('processedById');
    });
  },
});

export default migration;
