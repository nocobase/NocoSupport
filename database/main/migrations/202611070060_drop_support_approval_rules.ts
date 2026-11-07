import { defineMigration } from '@nocobase/db';

// Who approves an item is now the approval lifecycle's `approvers` parameters, so the approval rules go, with what was
// in them: the rules were not carried over. Approvals keep `ruleId`, which never had a foreign key, as history.
// `down` brings the table back empty, exactly as 202610300008 created it.

export default defineMigration({
  name: '202611070060_drop_support_approval_rules',
  async up({ builder }) {
    await builder.dropCollection('approvalRules');
  },
  async down({ builder }) {
    await builder.createCollection('approvalRules', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('itemId', { length: 36, nullable: true });
      collection.decimal('minAmount', { precision: 14, scale: 2, nullable: true });
      collection.string('approverId', { length: 64, nullable: false });
      collection.integer('sort', { nullable: false, defaultValue: 0 });
      collection.boolean('enabled', { nullable: false, defaultValue: true });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.datetimeTz('updatedAt', { nullable: false });
      collection.integer('version', { nullable: false, defaultValue: 1 });
      collection.optimisticLock('version');
      collection.primary('id', { name: 'pk_approval_rules' });
      collection.foreignKey('itemId', {
        references: { collection: 'approvalItems', fields: ['id'] },
        name: 'fk_approval_rules_item',
      });
      collection.index('sort', { name: 'ix_approval_rules_sort' });
    });
  },
});
