import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A company's LinkedIn page, kept as typed (the address is checked to be a LinkedIn company or page address, nothing
// is fetched from LinkedIn), and its annual revenue in a currency: a decimal amount and a three-letter ISO 4217 code,
// both optional, as NocoCRM records them.
const migration: MigrationDefinition = defineMigration({
  name: '202611030001_add_company_linkedin_and_revenue',
  async up({ builder }) {
    await builder.alterCollection('companies', (collection) => {
      collection.string('linkedin', { length: 2048, nullable: true });
      collection.decimal('annualRevenue', {
        precision: 18,
        scale: 2,
        nullable: true,
      });
      collection.string('currency', { length: 3, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('companies', (collection) => {
      collection.dropField('currency');
      collection.dropField('annualRevenue');
      collection.dropField('linkedin');
    });
  },
});

export default migration;
