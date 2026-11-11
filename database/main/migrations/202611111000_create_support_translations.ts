import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// What customers write, translated into the team's working language. A row is one piece of what the customer wrote, a
// ticket's opening (its title and description, `sourceKey` `ticket`) or one of their messages (`sourceKey` the entry's
// id), in one target language: the language it was found to be written in, a language the customer asked to be answered
// in, and the translation, empty when it needed none. The ticket keeps the language to answer the customer in, read from
// these, and whether a person chose it (`person`), the customer asked for it (`requested`) or it was found (`detected`).
const migration: MigrationDefinition = defineMigration({
  name: '202611111000_create_support_translations',
  async up({ builder }) {
    await builder.createCollection('supportTranslations', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('ticketId', { length: 36, nullable: false });
      c.string('sourceKey', { length: 36, nullable: false });
      c.string('targetLanguage', { length: 16, nullable: false });
      c.string('language', { length: 16, nullable: true });
      c.string('requested', { length: 16, nullable: true });
      c.text('title', { nullable: true });
      c.text('text', { nullable: true });
      c.string('runId', { length: 36, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.primary('id', { name: 'pk_support_translations' });
      c.unique(['ticketId', 'sourceKey', 'targetLanguage'], {
        name: 'uq_support_translations_source',
      });
    });
    await builder.alterCollection('tickets', (c) => {
      c.string('customerLanguage', { length: 16, nullable: true });
      c.string('customerLanguageSource', { length: 16, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('tickets', (c) => {
      c.dropField('customerLanguageSource');
      c.dropField('customerLanguage');
    });
    await builder.dropCollection('supportTranslations');
  },
});

export default migration;
