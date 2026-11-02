import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A company's short name: what the team calls the customer, shown where space is tight (lists, ticket rows) in place
// of a long legal name. Optional; null means the full name is shown everywhere.
const migration: MigrationDefinition = defineMigration({
  name: '202611020006_add_company_short_name',
  async up({ builder }) {
    await builder.alterCollection('companies', (collection) => {
      collection.string('shortName', { length: 64, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('companies', (collection) => {
      collection.dropField('shortName');
    });
  },
});

export default migration;
