import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Who set incoming mail aside, so the ignored list can say it under when: a person who ignored it by hand. Mail the
// automatic filter or the ignored senders set aside, and mail ignored before this, has nobody.
const migration: MigrationDefinition = defineMigration({
  name: '202611131800_add_support_mail_ignored_by',
  async up({ builder }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.string('ignoredById', { length: 64, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.dropField('ignoredById');
    });
  },
});

export default migration;
