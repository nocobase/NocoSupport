import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The preset workflows' application-owned settings. `supportSettings` holds one versioned record per key (`reminders`:
// the service-expiring window and the SLA and task due-soon reminder switches; `assignment`: the auto-assignment
// switch), and `supportSettingChanges` every saved version of it: who, when, what. Auto-assignment: the ordered rules that pick an owner for a ticket created without one. Each condition is a list
// (empty or null: any); the time window is optional (weekdays and a from–to time in a time zone). The strategy picks
// among `assigneeIds`: `fixed` (the first eligible one), `roundRobin` (the next in turn, from the `supportCounters`
// row `assignmentRule:<id>`) or `leastLoad` (the fewest open tickets). Every field is spelled out here.
const migration: MigrationDefinition = defineMigration({
  name: '202610300012_create_support_presets',
  async up({ builder }) {
    await builder.createCollection('assignmentRules', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('name', { length: 64, nullable: false });
      collection.integer('sort', { nullable: false, defaultValue: 0 });
      collection.boolean('enabled', { nullable: false, defaultValue: true });
      collection.json('serviceIds', { nullable: true });
      collection.json('tagIds', { nullable: true });
      collection.json('sources', { nullable: true });
      collection.json('priorities', { nullable: true });
      collection.json('weekdays', { nullable: true });
      collection.string('timeFrom', { length: 5, nullable: true });
      collection.string('timeTo', { length: 5, nullable: true });
      collection.string('timezone', { length: 64, nullable: true });
      collection.string('strategy', { length: 16, nullable: false });
      collection.json('assigneeIds', { nullable: false });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.datetimeTz('updatedAt', { nullable: false });
      collection.integer('version', { nullable: false, defaultValue: 1 });
      collection.optimisticLock('version');
      collection.primary('id', { name: 'pk_assignment_rules' });
      collection.index('sort', { name: 'ix_assignment_rules_sort' });
    });

    await builder.createCollection('supportSettings', (collection) => {
      collection.string('key', { length: 64, nullable: false });
      collection.json('values', { nullable: false });
      collection.string('updatedById', { length: 64, nullable: true });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.datetimeTz('updatedAt', { nullable: false });
      collection.integer('version', { nullable: false, defaultValue: 1 });
      collection.optimisticLock('version');
      collection.primary('key', { name: 'pk_support_settings' });
    });

    await builder.createCollection('supportSettingChanges', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('key', { length: 64, nullable: false });
      collection.integer('version', { nullable: false });
      collection.json('values', { nullable: false });
      collection.json('previous', { nullable: true });
      collection.string('actorId', { length: 64, nullable: true });
      collection.datetimeTz('at', { nullable: false });
      collection.primary('id', { name: 'pk_support_setting_changes' });
      collection.unique(['key', 'version'], {
        name: 'uq_support_setting_changes_version',
      });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportSettingChanges');
    await builder.dropCollection('supportSettings');
    await builder.dropCollection('assignmentRules');
  },
});

export default migration;
