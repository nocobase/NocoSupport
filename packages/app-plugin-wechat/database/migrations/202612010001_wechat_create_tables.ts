import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// What WeCom's protocol needs kept between fetches: the cursor each customer service account's messages are read from,
// per connection.

const migration: MigrationDefinition = defineMigration({
  name: '202612010001_wechat_create_tables',
  async up({ builder }) {
    await builder.createCollection('wechatCursors', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('connectionId', { length: 64, nullable: false });
      // The customer service account (`open_kfid`).
      c.string('openKfId', { length: 64, nullable: false });
      c.string('cursor', { length: 255, nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.unique(['connectionId', 'openKfId']);
    });
  },
  async down({ builder }) {
    await builder.dropCollection('wechatCursors');
  },
});

export default migration;
