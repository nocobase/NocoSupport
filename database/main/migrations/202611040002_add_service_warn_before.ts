import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// How long before each SLA target a service warns: { urgent|high|normal|low: { firstResponse, nextResponse, resolution } }
// in minutes, null for no warning. A service without it, as every one saved before this, warns by its `warnPercent`.
const migration: MigrationDefinition = defineMigration({
  name: '202611040002_add_service_warn_before',
  async up({ builder }) {
    await builder.alterCollection('services', (collection) => {
      collection.json('warnBefore', { nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('services', (collection) => {
      collection.dropField('warnBefore');
    });
  },
});

export default migration;
