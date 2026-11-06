import { defineMigration } from '@nocobase/db';

// Teams' connection: one bot. Its conversations use the IM channels' tables; what those have no place for is where each
// channel's conversations are served from, which only arrives with an activity and which every send needs.
export default defineMigration({
  name: '202611060014_create_support_teams',
  async up({ builder }) {
    await builder.createCollection('supportTeamsApps', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('appId', { length: 64, nullable: false });
      c.text('appSecret', { nullable: false });
      c.string('tenantId', { length: 64, nullable: false });
      c.boolean('multiTenant', { nullable: false, defaultValue: false });
      c.boolean('enabled', { nullable: false, defaultValue: false });
      c.datetimeTz('lastActivityAt', { nullable: true });
      c.string('serviceUserId', { length: 255, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });
    await builder.createCollection('supportTeamsChannels', (c) => {
      c.string('chatId', { length: 255, nullable: false }).primary();
      c.string('serviceUrl', { length: 512, nullable: false });
      c.string('teamId', { length: 255, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportTeamsChannels');
    await builder.dropCollection('supportTeamsApps');
  },
});
