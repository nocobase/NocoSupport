import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The demo dataset (server/support/demo): one row of its state, and every record an import created, by collection
// and id, so removing it deletes exactly those records and what hangs off them. Every field is spelled out here.
const migration: MigrationDefinition = defineMigration({
  name: '202611020005_create_support_demo_data',
  async up({ builder }) {
    // One row, id `demo`: none, importing, present, removing or failed, with how far a run has got.
    await builder.createCollection('supportDemoState', (collection) => {
      collection.string('id', { length: 16, nullable: false });
      collection.string('status', { length: 16, nullable: false });
      collection.string('language', { length: 16, nullable: true });
      // What a failed run was doing: `import` or `clear`.
      collection.string('action', { length: 16, nullable: true });
      collection.integer('progress', { nullable: false, defaultValue: 0 });
      collection.text('error', { nullable: true });
      collection.string('actorId', { length: 64, nullable: true });
      // The demo accounts: [{ userId, username, email, name, role }].
      collection.json('accounts', { nullable: true });
      // The demo accounts' password, generated per import; shown to whoever may manage the dataset.
      collection.string('password', { length: 64, nullable: true });
      collection.datetimeTz('startedAt', { nullable: true });
      collection.datetimeTz('importedAt', { nullable: true });
      // Moved on while a run works: a run whose heartbeat stopped was interrupted.
      collection.datetimeTz('heartbeatAt', { nullable: true });
      collection.datetimeTz('updatedAt', { nullable: false });
      collection.primary('id', { name: 'pk_support_demo_state' });
    });
    await builder.createCollection('supportDemoRecords', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('collection', { length: 64, nullable: false });
      collection.string('recordId', { length: 64, nullable: false });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.primary('id', { name: 'pk_support_demo_records' });
      collection.unique(['collection', 'recordId'], {
        name: 'uq_support_demo_records_record',
      });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportDemoRecords');
    await builder.dropCollection('supportDemoState');
  },
});

export default migration;
