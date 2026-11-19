import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202611190200_create_support_api_rate_windows',
  async up({ builder }) {
    await builder.createCollection('supportApiRateWindows', (c) => {
      c.string('id', { length: 160, nullable: false }).primary();
      c.integer('count', { nullable: false });
      c.boolean('noted', { nullable: false, defaultValue: false });
      c.datetimeTz('windowStart', { nullable: false });
      c.index('windowStart');
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportApiRateWindows');
  },
});
