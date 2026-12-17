import { defineMigration, type MigrationDefinition } from '@nocobase/db';

const migration: MigrationDefinition = defineMigration({
  name: '202612170001_add_support_mail_delivery_retries',
  async up({ builder }) {
    await builder.alterCollection('supportMailDeliveries', (c) => {
      c.integer('attempts', { nullable: false, defaultValue: 0 });
      c.datetimeTz('nextAttemptAt', { nullable: true });
      c.index(['mailboxId', 'status', 'createdAt', 'id'], {
        name: 'ix_support_mail_delivery_queue',
      });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportMailDeliveries', (c) => {
      c.dropIndex('ix_support_mail_delivery_queue');
    });
    await builder.alterCollection('supportMailDeliveries', (c) => {
      c.dropField('nextAttemptAt');
      c.dropField('attempts');
    });
  },
});

export default migration;
