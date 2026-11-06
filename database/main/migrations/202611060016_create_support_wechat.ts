import { defineMigration } from '@nocobase/db';

// WeChat's connection: one enterprise's app, over any customer service accounts it manages. Its conversations use the IM
// channels' tables, where a customer of an account stands as the group. WeChat hands out messages by a cursor, which has to
// be kept per account.
export default defineMigration({
  name: '202611060016_create_support_wechat',
  async up({ builder }) {
    await builder.createCollection('supportWechatApps', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('corpId', { length: 64, nullable: false });
      c.text('appSecret', { nullable: false });
      c.text('callbackToken', { nullable: false });
      c.text('encodingAesKey', { nullable: false });
      c.boolean('enabled', { nullable: false, defaultValue: false });
      c.string('locale', { length: 16, nullable: false });
      c.datetimeTz('lastCallbackAt', { nullable: true });
      c.string('serviceUserId', { length: 255, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });
    await builder.createCollection('supportWechatCursors', (c) => {
      c.string('openKfId', { length: 64, nullable: false }).primary();
      c.string('cursor', { length: 255, nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportWechatCursors');
    await builder.dropCollection('supportWechatApps');
  },
});
