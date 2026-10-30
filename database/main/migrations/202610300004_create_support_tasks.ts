import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Tasks: work someone owns with an optional due time, linked to any number of tickets, with a timeline of its own.
// The status, statusChangedAt and lifecycleVersion fields belong to the `tasks` lifecycle, whose transition log is
// the existing `lifecycleTransitions` table. Every field is spelled out here.
const migration: MigrationDefinition = defineMigration({
  name: '202610300004_create_support_tasks',
  async up({ builder }) {
    await builder.createCollection('tasks', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('title', { length: 255, nullable: false });
      collection.text('description', { nullable: true });
      collection.string('ownerId', { length: 64, nullable: false });
      collection.datetimeTz('dueAt', { nullable: true });
      collection.string('status', { length: 16, nullable: false });
      collection.datetimeTz('statusChangedAt', { nullable: false });
      collection.integer('lifecycleVersion', {
        nullable: false,
        defaultValue: 0,
      });
      collection.datetimeTz('completedAt', { nullable: true });
      collection.string('createdById', { length: 64, nullable: true });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.datetimeTz('updatedAt', { nullable: false });
      collection.primary('id', { name: 'pk_tasks' });
      collection.index(['status', 'statusChangedAt'], {
        name: 'ix_tasks_status_changed',
      });
      collection.index('ownerId', { name: 'ix_tasks_owner' });
      collection.index('dueAt', { name: 'ix_tasks_due' });
      collection.index('updatedAt', { name: 'ix_tasks_updated' });
    });

    // Which tickets a task serves: many to many, any companies.
    await builder.createCollection('ticketTaskLinks', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('ticketId', { length: 36, nullable: false });
      collection.string('taskId', { length: 36, nullable: false });
      collection.string('createdById', { length: 64, nullable: true });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.primary('id', { name: 'pk_ticket_task_links' });
      collection.unique(['ticketId', 'taskId'], {
        name: 'uq_ticket_task_links_pair',
      });
      collection.foreignKey('ticketId', {
        references: { collection: 'tickets', fields: ['id'] },
        name: 'fk_ticket_task_links_ticket',
      });
      collection.foreignKey('taskId', {
        references: { collection: 'tasks', fields: ['id'] },
        name: 'fk_ticket_task_links_task',
      });
      collection.index('taskId', { name: 'ix_ticket_task_links_task' });
      // The linked ticket, so a task list can filter by the tickets' company.
      collection.belongsTo('ticket', 'tickets', {
        foreignKey: 'ticketId',
        targetKey: 'id',
      });
    });

    // A task's links, so a list can filter by ticket without collecting ids first.
    await builder.alterCollection('tasks', (collection) => {
      collection.hasMany('ticketLinks', 'ticketTaskLinks', {
        foreignKey: 'taskId',
        sourceKey: 'id',
      });
    });

    // The task timeline, append-only: notes and activity. `changes` holds `[{ field, from, to }]`.
    await builder.createCollection('taskEntries', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('taskId', { length: 36, nullable: false });
      collection.datetimeTz('at', { nullable: false });
      collection.string('type', { length: 32, nullable: false });
      collection.string('actorType', { length: 16, nullable: false });
      collection.string('actorId', { length: 64, nullable: true });
      collection.text('content', { nullable: true });
      collection.string('action', { length: 64, nullable: true });
      collection.json('changes', { nullable: true });
      collection.primary('id', { name: 'pk_task_entries' });
      collection.foreignKey('taskId', {
        references: { collection: 'tasks', fields: ['id'] },
        name: 'fk_task_entries_task',
      });
      collection.index(['taskId', 'id'], { name: 'ix_task_entries_timeline' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('taskEntries');
    await builder.alterCollection('tasks', (collection) => {
      collection.dropFields('ticketLinks');
    });
    await builder.dropCollection('ticketTaskLinks');
    await builder.dropCollection('tasks');
  },
});

export default migration;
