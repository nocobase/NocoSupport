import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Who a task's issue is assigned to on its platform, as the platform names them, read with the rest of the issue so a
// task shows it beside its owner here. Empty on the rows before this until each is read again.
const migration: MigrationDefinition = defineMigration({
  name: '202611110300_add_task_external_assignee',
  async up({ builder }) {
    await builder.alterCollection('tasks', (collection) => {
      collection.string('externalAssignee', { length: 255, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('tasks', (collection) => {
      collection.dropField('externalAssignee');
    });
  },
});

export default migration;
