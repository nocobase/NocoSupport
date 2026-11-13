import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// What was changed on an approval while its applicant could still change it (its item, its approver, its description),
// shown in its history among its transitions and comments. `changes` names what it was and became as it read then,
// so a later rename does not rewrite the history. Every field is spelled out here.
const migration: MigrationDefinition = defineMigration({
  name: '202611132300_create_support_approval_activities',
  async up({ builder }) {
    await builder.createCollection('approvalActivities', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('approvalId', { length: 36, nullable: false });
      collection.string('actorId', { length: 64, nullable: false });
      collection.string('action', { length: 64, nullable: false });
      collection.json('changes', { nullable: true });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.primary('id', { name: 'pk_approval_activities' });
      collection.foreignKey('approvalId', {
        references: { collection: 'approvals', fields: ['id'] },
        name: 'fk_approval_activities_approval',
      });
      collection.index(['approvalId', 'createdAt'], {
        name: 'ix_approval_activities_approval_created',
      });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('approvalActivities');
  },
});

export default migration;
