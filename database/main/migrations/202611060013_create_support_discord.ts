import { defineMigration } from '@nocobase/db';

// Discord's connection: one bot, which can sit in any number of servers. Its conversations use the IM channels' tables.
export default defineMigration({
  name: '202611060013_create_support_discord',
  async up({ builder }) {
    await builder.createCollection('supportDiscordApps', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.text('botToken', { nullable: false });
      c.boolean('enabled', { nullable: false, defaultValue: false });
      c.string('applicationId', { length: 32, nullable: false });
      c.string('botUserId', { length: 32, nullable: false });
      c.string('botName', { length: 255, nullable: true });
      c.json('staffRoleIds', { nullable: true });
      c.string('serviceUserId', { length: 255, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportDiscordApps');
  },
});
