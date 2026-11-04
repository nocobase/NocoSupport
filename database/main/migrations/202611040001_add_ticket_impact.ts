import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// How far a problem reaches, as the customer said when submitting the ticket in the portal: `self`, `team` or
// `business`. Optional, and a fact of the submission: the ticket's priority is set from it once and can then change.
const migration: MigrationDefinition = defineMigration({
  name: '202611040001_add_ticket_impact',
  async up({ builder }) {
    await builder.alterCollection('tickets', (collection) => {
      collection.string('impact', { length: 16, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('tickets', (collection) => {
      collection.dropField('impact');
    });
  },
});

export default migration;
