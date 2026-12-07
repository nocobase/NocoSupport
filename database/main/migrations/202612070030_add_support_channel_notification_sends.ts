import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Channel notification rules for facts found by time, an SLA breach and a ticket nobody has taken: a rule for the
// latter waits its own number of minutes after a ticket is created (`delayMinutes`, null for the other events), and
// each fact a rule posts is recorded once (`channelNotificationSends`), so the next sweep does not post it again. The
// routes remove a rule's records with the rule.
const migration: MigrationDefinition = defineMigration({
  name: '202612070030_add_support_channel_notification_sends',
  async up({ builder }) {
    await builder.alterCollection('channelNotificationRules', (c) => {
      c.integer('delayMinutes', { nullable: true });
    });
    await builder.createCollection('channelNotificationSends', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('ruleId', { length: 36, nullable: false });
      c.string('factKey', { length: 128, nullable: false });
      c.string('notificationId', { length: 64, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.primary('id', { name: 'pk_channel_notification_sends' });
      c.unique(['ruleId', 'factKey'], {
        name: 'uq_channel_notification_sends_fact',
      });
      c.index('ruleId', { name: 'ix_channel_notification_sends_rule' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('channelNotificationSends');
    await builder.alterCollection('channelNotificationRules', (c) => {
      c.dropField('delayMinutes');
    });
  },
});

export default migration;
