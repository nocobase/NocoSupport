import { defineMigration } from '@nocobase/db';

// WhatsApp's message templates, copied from Meta so a ticket can offer them without a call, and what a delivery needs
// besides its words when it is sent as a template.
export default defineMigration({
  name: '202611060012_create_support_whatsapp_templates',
  async up({ builder }) {
    await builder.alterCollection('supportWhatsappApps', (c) => {
      c.string('wabaId', { length: 255, nullable: true });
      c.datetimeTz('templatesSyncedAt', { nullable: true });
      c.string('templatesSyncError', { length: 64, nullable: true });
    });
    await builder.createCollection('supportWhatsappTemplates', (c) => {
      c.string('id', { length: 255, nullable: false }).primary();
      c.string('name', { length: 512, nullable: false });
      c.string('language', { length: 32, nullable: false });
      c.string('category', { length: 32, nullable: false });
      c.string('status', { length: 32, nullable: false });
      c.string('parameterFormat', { length: 16, nullable: false });
      c.json('components', { nullable: false });
      c.datetimeTz('syncedAt', { nullable: false });
      c.index('status');
    });
    await builder.alterCollection('supportImDeliveries', (c) => {
      c.json('payload', { nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportImDeliveries', (c) => {
      c.dropField('payload');
    });
    await builder.dropCollection('supportWhatsappTemplates');
    await builder.alterCollection('supportWhatsappApps', (c) => {
      c.dropField('templatesSyncError');
      c.dropField('templatesSyncedAt');
      c.dropField('wabaId');
    });
  },
});
