import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The message templates of each WhatsApp connection's business account, as last copied from Meta. A connection's own
// settings and secrets are a row of `connections` (`@nocobase/app-plugin-connections`).

const migration: MigrationDefinition = defineMigration({
  name: '202612010001_whatsapp_create_tables',
  async up({ builder }) {
    await builder.createCollection('whatsappTemplates', (c) => {
      c.string('id', { length: 64, nullable: false }).primary();
      c.string('connectionId', { length: 64, nullable: false });
      // Meta's id for the template.
      c.string('templateId', { length: 255, nullable: false });
      c.string('name', { length: 512, nullable: false });
      c.string('language', { length: 32, nullable: false });
      c.string('category', { length: 32, nullable: false });
      c.string('status', { length: 32, nullable: false });
      c.string('parameterFormat', { length: 16, nullable: false });
      c.json('components', { nullable: false });
      c.datetimeTz('syncedAt', { nullable: false });
      c.unique(['connectionId', 'templateId']);
    });
  },
  async down({ builder }) {
    await builder.dropCollection('whatsappTemplates');
  },
});

export default migration;
