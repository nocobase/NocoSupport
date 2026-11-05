import { defineMigration } from '@nocobase/db';

// Webhooks of the API channel: where one API access wants to be told about changes, and what is owed to it. A delivery
// is written in the transaction of the change it reports and carries only references, never the conversation.
export default defineMigration({
  name: '202611060001_create_support_webhooks',
  async up({ builder }) {
    await builder.alterCollection('supportApiClients', (c) => {
      c.text('webhookUrl', { nullable: true });
      c.text('webhookSecret', { nullable: true });
      c.json('webhookEvents', { nullable: true });
      c.boolean('webhookEnabled', { nullable: false, defaultValue: false });
    });
    await builder.createCollection('supportWebhookDeliveries', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('clientId', { length: 36, nullable: false });
      c.string('event', { length: 32, nullable: false });
      c.string('ticketId', { length: 36, nullable: true });
      c.json('payload', { nullable: false });
      c.string('state', { length: 16, nullable: false });
      c.integer('attempts', { nullable: false, defaultValue: 0 });
      c.datetimeTz('nextAttemptAt', { nullable: true });
      c.datetimeTz('claimedUntil', { nullable: true });
      c.integer('lastStatusCode', { nullable: true });
      c.string('lastError', { length: 32, nullable: true });
      c.datetimeTz('deliveredAt', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.index(['state', 'nextAttemptAt']);
      c.index(['clientId', 'createdAt']);
      c.foreignKey('clientId', {
        references: { collection: 'supportApiClients', fields: ['id'] },
      });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportWebhookDeliveries');
    await builder.alterCollection('supportApiClients', (c) => {
      c.dropField('webhookEnabled');
      c.dropField('webhookEvents');
      c.dropField('webhookSecret');
      c.dropField('webhookUrl');
    });
  },
});
