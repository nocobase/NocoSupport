import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Where the support business posts an event to a team chat channel: one row per event and target. The target is a
// connection of the Connections plugin (a Discord bot, with the channel it posts in, or a Discord channel webhook, which
// has its own channel and so no `channelId`). The same target is added once per event; the routes also refuse a
// second webhook target, whose null `channelId` a unique constraint does not compare.
const migration: MigrationDefinition = defineMigration({
  name: '202612070010_create_support_channel_notification_rules',
  async up({ builder }) {
    await builder.createCollection('channelNotificationRules', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('event', { length: 32, nullable: false });
      c.string('connectionId', { length: 64, nullable: false });
      c.string('channelId', { length: 32, nullable: true });
      c.boolean('enabled', { nullable: false, defaultValue: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.primary('id', { name: 'pk_channel_notification_rules' });
      c.unique(['event', 'connectionId', 'channelId'], {
        name: 'uq_channel_notification_rules_target',
      });
      c.index('connectionId', {
        name: 'ix_channel_notification_rules_connection',
      });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('channelNotificationRules');
  },
});

export default migration;
