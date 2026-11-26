import { defineMigration } from '@nocobase/db';

// What the agents wrote on a ticket (a draft, a handover's note, a reply they sent, a summary) translated for a
// colleague to read, kept by the words' hash and the language so that the next colleague who asks reads it with no model
// call; the run that translated it. Removed with the ticket.
export default defineMigration({
  name: '202611260400_create_support_text_translations',
  async up({ builder }) {
    await builder.createCollection('supportTextTranslations', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('ticketId', { length: 36, nullable: false });
      c.string('textHash', { length: 64, nullable: false });
      c.string('targetLanguage', { length: 16, nullable: false });
      c.text('text', { nullable: false });
      c.string('runId', { length: 36, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.primary('id', { name: 'pk_support_text_translations' });
      c.unique(['ticketId', 'textHash', 'targetLanguage'], {
        name: 'uq_support_text_translations',
      });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportTextTranslations');
  },
});
