import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A ticket has one next response target but many rounds of it: each customer message after a reply starts one, and the
// reply ends it. The ticket stores only the round running now, so each one that ends leaves a row here: what it was
// held to, when it ended, and whether that was late. Rounds from before this table were not kept and cannot be rebuilt.
const migration: MigrationDefinition = defineMigration({
  name: '202611050001_create_ticket_next_responses',
  async up({ builder }) {
    await builder.createCollection('ticketNextResponses', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('ticketId', { length: 36, nullable: false });
      collection.datetimeTz('startedAt', { nullable: false });
      collection.datetimeTz('dueAt', { nullable: false });
      collection.datetimeTz('endedAt', { nullable: false });
      collection.boolean('late', { nullable: false });
      collection.primary('id', { name: 'pk_ticket_next_responses' });
      collection.foreignKey('ticketId', {
        references: { collection: 'tickets', fields: ['id'] },
        name: 'fk_ticket_next_responses_ticket',
      });
      collection.index('ticketId', { name: 'ix_ticket_next_responses_ticket' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('ticketNextResponses');
  },
});

export default migration;
