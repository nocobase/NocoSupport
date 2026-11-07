import { defineMigration } from '@nocobase/db';

// The IMAP/SMTP servers an administrator set up, which the Mail plugin otherwise reads only from its
// configuration file. `key` is the provider name Mail stores on each connected account, so it never changes.
export default defineMigration({
  name: '202611070030_create_support_mail_servers',
  async up({ builder }) {
    await builder.createCollection('supportMailServers', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('key', { length: 120, nullable: false }).unique();
      c.string('name', { length: 120, nullable: false });
      c.string('imapHost', { length: 255, nullable: false });
      c.integer('imapPort', { nullable: false });
      c.boolean('imapSecure', { nullable: false });
      c.string('smtpHost', { length: 255, nullable: false });
      c.integer('smtpPort', { nullable: false });
      c.boolean('smtpSecure', { nullable: false });
      c.string('sentCopyMode', { length: 16, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportMailServers');
  },
});
