import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A company's logo: the id of an uploaded image in `supportFiles`, attached with its own owner type
// (`companyLogo`), so it never shows among the company's attachments. Optional; replacing or removing the logo
// deletes the old file, so no foreign key holds the column.
const migration: MigrationDefinition = defineMigration({
  name: '202611030002_add_company_logo',
  async up({ builder }) {
    await builder.alterCollection('companies', (collection) => {
      collection.string('logoFileId', { length: 64, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('companies', (collection) => {
      collection.dropField('logoFileId');
    });
  },
});

export default migration;
