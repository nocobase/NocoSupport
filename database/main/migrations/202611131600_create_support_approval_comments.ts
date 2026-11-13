import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Comments on an approval: what its applicant, its approver and anyone else who may open it say while it is decided,
// shown in its history in time order. Text only (Markdown), with no files. Every field is spelled out here.
const migration: MigrationDefinition = defineMigration({
  name: '202611131600_create_support_approval_comments',
  async up({ builder }) {
    await builder.createCollection('approvalComments', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('approvalId', { length: 36, nullable: false });
      collection.string('authorId', { length: 64, nullable: false });
      collection.text('content', { nullable: false });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.datetimeTz('updatedAt', { nullable: false });
      collection.primary('id', { name: 'pk_approval_comments' });
      collection.foreignKey('approvalId', {
        references: { collection: 'approvals', fields: ['id'] },
        name: 'fk_approval_comments_approval',
      });
      collection.index(['approvalId', 'createdAt'], {
        name: 'ix_approval_comments_approval_created',
      });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('approvalComments');
  },
});

export default migration;
