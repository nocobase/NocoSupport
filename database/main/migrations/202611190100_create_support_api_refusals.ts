import { defineMigration } from '@nocobase/db';

// What the API channel refused of an API access, so the people who manage it can see that a customer's system is
// calling and failing: when, what it tried, and why. Only the reason and the field it concerned are kept, never what
// was sent. A table of its own rather than fields on `supportApiClients`, which `supportWebhookDeliveries` refers to.
export default defineMigration({
  name: '202611190100_create_support_api_refusals',
  async up({ builder }) {
    await builder.createCollection('supportApiRefusals', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('clientId', { length: 36, nullable: false });
      c.datetimeTz('at', { nullable: false });
      c.string('operation', { length: 32, nullable: false });
      c.integer('status', { nullable: false });
      c.string('reason', { length: 64, nullable: false });
      c.string('field', { length: 64, nullable: true });
      c.index(['clientId', 'at']);
      c.foreignKey('clientId', {
        references: { collection: 'supportApiClients', fields: ['id'] },
      });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportApiRefusals');
  },
});
