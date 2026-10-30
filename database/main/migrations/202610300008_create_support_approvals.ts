import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Business approvals: what an approval is for (a settings dictionary), the rules that pick its approver (settings),
// and the approvals themselves, each on one ticket. The status, statusChangedAt and lifecycleVersion fields belong to
// the `approvals` lifecycle, whose log is the existing `lifecycleTransitions` table. Amounts carry no currency in
// phase one. Every field is spelled out here.
const migration: MigrationDefinition = defineMigration({
  name: '202610300008_create_support_approvals',
  async up({ builder }) {
    // What an approval is for. A null `name` shows the translated built-in label of `key`.
    await builder.createCollection('approvalItems', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('key', { length: 64, nullable: false });
      collection.string('name', { length: 64, nullable: true });
      collection.boolean('builtIn', { nullable: false, defaultValue: false });
      collection.integer('sort', { nullable: false, defaultValue: 0 });
      collection.boolean('enabled', { nullable: false, defaultValue: true });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.datetimeTz('updatedAt', { nullable: false });
      collection.integer('version', { nullable: false, defaultValue: 1 });
      collection.optimisticLock('version');
      collection.primary('id', { name: 'pk_approval_items' });
      collection.unique('key', { name: 'uq_approval_items_key' });
    });

    // Who approves: the first enabled rule by `sort` whose item (null: any) and minimum amount (null: any) match.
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

    // `ruleId` records which rule picked the approver at submission; it has no foreign key, so a rule can be
    // deleted later without touching the approvals it once decided.
    await builder.createCollection('approvals', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.integer('number', { nullable: false });
      collection.string('itemId', { length: 36, nullable: false });
      collection.string('ticketId', { length: 36, nullable: false });
      collection.decimal('amount', { precision: 14, scale: 2, nullable: true });
      collection.text('description', { nullable: true });
      collection.string('applicantId', { length: 64, nullable: false });
      collection.string('approverId', { length: 64, nullable: true });
      collection.string('approverSource', { length: 16, nullable: true });
      collection.string('ruleId', { length: 36, nullable: true });
      collection.string('status', { length: 16, nullable: false });
      collection.datetimeTz('statusChangedAt', { nullable: false });
      collection.integer('lifecycleVersion', {
        nullable: false,
        defaultValue: 0,
      });
      collection.datetimeTz('submittedAt', { nullable: true });
      collection.datetimeTz('decidedAt', { nullable: true });
      collection.text('decisionComment', { nullable: true });
      collection.string('createdById', { length: 64, nullable: true });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.datetimeTz('updatedAt', { nullable: false });
      collection.primary('id', { name: 'pk_approvals' });
      collection.unique('number', { name: 'uq_approvals_number' });
      collection.foreignKey('itemId', {
        references: { collection: 'approvalItems', fields: ['id'] },
        name: 'fk_approvals_item',
      });
      collection.foreignKey('ticketId', {
        references: { collection: 'tickets', fields: ['id'] },
        name: 'fk_approvals_ticket',
      });
      collection.index(['status', 'statusChangedAt'], {
        name: 'ix_approvals_status_changed',
      });
      collection.index('ticketId', { name: 'ix_approvals_ticket' });
      collection.index('applicantId', { name: 'ix_approvals_applicant' });
      collection.index('approverId', { name: 'ix_approvals_approver' });
      collection.index('updatedAt', { name: 'ix_approvals_updated' });
      // The ticket, so a list can search by its number and title.
      collection.belongsTo('ticket', 'tickets', {
        foreignKey: 'ticketId',
        targetKey: 'id',
      });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('approvals');
    await builder.dropCollection('approvalRules');
    await builder.dropCollection('approvalItems');
  },
});

export default migration;
