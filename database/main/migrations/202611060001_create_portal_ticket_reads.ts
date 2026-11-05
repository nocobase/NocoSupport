import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// When a customer last opened a ticket in the portal, each for themselves: a support reply after it is unread to them.
const migration: MigrationDefinition = defineMigration({
  name: '202611060001_create_portal_ticket_reads',
  async up({ builder }) {
    await builder.createCollection('portalTicketReads', (collection) => {
      collection.string('ticketId', { length: 36, nullable: false });
      collection.string('userId', { length: 64, nullable: false });
      collection.datetimeTz('readAt', { nullable: false });
      collection.primary(['ticketId', 'userId'], {
        name: 'pk_portal_ticket_reads',
      });
      collection.foreignKey('ticketId', {
        references: { collection: 'tickets', fields: ['id'] },
        name: 'fk_portal_ticket_reads_ticket',
      });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('portalTicketReads');
  },
});

export default migration;
