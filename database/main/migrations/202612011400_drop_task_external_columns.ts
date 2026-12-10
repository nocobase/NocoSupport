import { defineMigration } from '@nocobase/db';

// A task that follows an issue keeps the issue in `issueLinks` now (`@nocobase/app-plugin-issue-tracking`), which
// `202612011000_move_support_github_to_connections` and the Linear, Jira and NocoBase Studio ones after it filled from
// these columns: the platform, the key, the address, the assignee and how the last read went go from `tasks`, with their
// indexes. `source` stays: `external` still says the issue speaks for the task.
//
// `down` makes the columns again, field for field as `202611080050_add_github_tasks` and
// `202611110300_add_task_external_assignee` made them, and fills them from each task's link.

const str = (value: unknown): string =>
  typeof value === 'string' ? value : '';

export default defineMigration({
  name: '202612011400_drop_task_external_columns',
  // Not in a transaction: SQLite drops a column by rebuilding the table, and can set its foreign key checks aside only
  // outside one; `ticketTaskLinks` and `taskEntries` refer to `tasks`.
  transaction: false,
  async up({ builder }) {
    await builder.alterCollection('tasks', (collection) => {
      collection.dropIndex('idx_tasks_synced_at');
      // unique() made a constraint, which PostgreSQL will not drop as an index; where the constraint is an
      // index (SQLite, MySQL) this drops the index.
      collection.dropConstraint('uq_tasks_external');
    });
    await builder.alterCollection('tasks', (collection) => {
      collection.dropField('externalAssignee');
      collection.dropField('externalUpdatedAt');
      collection.dropField('syncedAt');
      collection.dropField('syncError');
      collection.dropField('syncStatus');
      collection.dropField('externalUrl');
      collection.dropField('externalKey');
      collection.dropField('externalPlatform');
    });
  },
  async down({ builder, query }) {
    await builder.alterCollection('tasks', (collection) => {
      collection.string('externalPlatform', { length: 16, nullable: true });
      collection.string('externalKey', { length: 255, nullable: true });
      collection.string('externalUrl', { length: 1024, nullable: true });
      collection.string('syncStatus', { length: 16, nullable: true });
      collection.string('syncError', { length: 64, nullable: true });
      collection.datetimeTz('syncedAt', { nullable: true });
      collection.datetimeTz('externalUpdatedAt', { nullable: true });
      collection.string('externalAssignee', { length: 255, nullable: true });
    });
    for (const link of await query
      .selectFrom('issueLinks')
      .selectAll()
      .where('subjectType', '=', 'task')
      .orderBy('createdAt', 'asc')
      .execute())
      await query
        .updateTable('tasks')
        .set({
          externalPlatform: str(link.platform),
          externalKey: str(link.key),
          externalUrl: str(link.url),
          syncStatus: str(link.syncStatus) || 'synced',
          syncError: link.syncError ?? null,
          syncedAt: link.syncedAt ?? null,
          externalUpdatedAt: link.externalUpdatedAt ?? null,
          externalAssignee: link.assignee ?? null,
        })
        .where('id', '=', str(link.subjectId))
        .where('externalPlatform', 'is', null)
        .execute();
    await builder.alterCollection('tasks', (collection) => {
      collection.unique(['externalPlatform', 'externalKey'], {
        name: 'uq_tasks_external',
      });
      collection.index('syncedAt', { name: 'idx_tasks_synced_at' });
    });
  },
});
