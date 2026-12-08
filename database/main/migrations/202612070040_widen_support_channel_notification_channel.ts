import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A channel notification rule's `channelId` also holds a Feishu group's id (`oc_` and 32 characters), longer than the
// Discord channel ids it was sized for. Down drops the rules whose channel no longer fits, with what they recorded.
const migration: MigrationDefinition = defineMigration({
  name: '202612070040_widen_support_channel_notification_channel',
  async up({ builder }) {
    await builder.alterField('channelNotificationRules', 'channelId', {
      type: 'string',
      length: 64,
      nullable: true,
    });
  },
  async down({ builder, query }) {
    const rules = await query
      .selectFrom('channelNotificationRules')
      .select(['id', 'channelId'])
      .where('channelId', 'is not', null)
      .execute();
    const ids = rules
      .filter((row) => String(row.channelId).length > 32)
      .map((row) => String(row.id));
    if (ids.length) {
      await query
        .deleteFrom('channelNotificationSends')
        .where('ruleId', 'in', ids)
        .execute();
      await query
        .deleteFrom('channelNotificationRules')
        .where('id', 'in', ids)
        .execute();
    }
    await builder.alterField('channelNotificationRules', 'channelId', {
      type: 'string',
      length: 32,
      nullable: true,
    });
  },
});

export default migration;
