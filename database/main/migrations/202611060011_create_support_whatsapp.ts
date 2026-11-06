import { defineMigration } from '@nocobase/db';

// WhatsApp's connection: one number on one Meta app. Its conversations use the IM channels' tables, where a customer's
// number stands as the group.
export default defineMigration({
  name: '202611060011_create_support_whatsapp',
  async up({ builder }) {
    await builder.createCollection('supportWhatsappApps', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('phoneNumberId', { length: 255, nullable: false });
      c.text('accessToken', { nullable: false });
      c.text('appSecret', { nullable: false });
      c.text('verifyToken', { nullable: false });
      c.boolean('enabled', { nullable: false, defaultValue: false });
      c.string('displayPhone', { length: 64, nullable: true });
      c.string('displayName', { length: 255, nullable: true });
      c.string('locale', { length: 16, nullable: false });
      c.datetimeTz('lastWebhookAt', { nullable: true });
      c.string('serviceUserId', { length: 255, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportWhatsappApps');
  },
});
