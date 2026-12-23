import { createHash } from 'node:crypto';

import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Business approvals moved to the approvals plugin (`@nocobase/app-plugin-approvals`, package
// `approvals/support-request/`), so the application's own approvals go, with what they held: nothing is carried over.
// Dropped: `approvals`, its comments (`approvalComments`) and its edits (`approvalActivities`). Deleted with them: the
// `approvals` lifecycle's log, its saved parameters and each approval's frozen parameters, and the rows of the files
// attached to approvals (`supportFiles` with owner type `approval`; their stored objects stay on the disk).
//
// `approvalItems` stays as an empty table: the merged seeds 202610300009 and 202611070040 write it on every new
// installation, and seeds run after all migrations. `202612220002_support_drop_approval_data` empties it, with the
// rest of the data seeds wrote for approvals.
//
// `down` recreates the three tables empty, exactly as they last stood (202610300008, 202611131600, 202611132300 and the
// `lifecycleDefinition` column of 202611230100). What `up` deleted is not restored.

const SCOPE = 'default';
const LIFECYCLE = 'approvals';
/** The keys the approvals lifecycle saved its parameters under: its own, and its group's before 202611230200. */
const PARAMETER_KEYS = ['approvals', 'approvers'];

/** The lifecycle store's identity of a head, a version or a snapshot: a hash of its parts. */
const identity = (...parts: readonly (string | number)[]): string =>
  createHash('sha256').update(JSON.stringify(parts)).digest('hex');

const chunks = <T>(items: readonly T[], size = 400): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );

const migration: MigrationDefinition = defineMigration({
  name: '202612220001_drop_support_approvals',
  async up({ builder, query }) {
    const ids = (
      await query.selectFrom('approvals').select('id').execute()
    ).map((row) => String(row.id));

    // The lifecycle's log, and each approval's frozen parameters.
    for (const table of ['lifecycleEffectRuns', 'lifecycleTransitions'])
      await query.deleteFrom(table).where('lifecycle', '=', LIFECYCLE).execute();
    for (const part of chunks(ids)) {
      const keys = part.map((id) => identity(SCOPE, LIFECYCLE, id));
      await query
        .deleteFrom('lifecycleParameterUsages')
        .where('recordKey', 'in', keys)
        .execute();
      await query
        .deleteFrom('lifecycleParameterSnapshots')
        .where('id', 'in', keys)
        .execute();
    }
    // The saved parameters: every revision of each key, the reviewer selections they held, and the head.
    for (const key of PARAMETER_KEYS) {
      const head = await query
        .selectFrom('lifecycleParameterHeads')
        .select('revision')
        .where('id', '=', identity(SCOPE, key))
        .executeTakeFirst();
      const revisions = Number(head?.revision ?? 0);
      const versions = Array.from({ length: revisions }, (_, index) =>
        identity(SCOPE, key, index + 1),
      );
      for (const part of chunks(versions)) {
        await query
          .deleteFrom('lifecycleParameterSelections')
          .where('versionId', 'in', part)
          .execute();
        await query
          .deleteFrom('lifecycleParameterVersions')
          .where('id', 'in', part)
          .execute();
      }
      await query
        .deleteFrom('lifecycleParameterHeads')
        .where('id', '=', identity(SCOPE, key))
        .execute();
    }

    await query
      .deleteFrom('supportFiles')
      .where('ownerType', '=', 'approval')
      .execute();

    // Those referring to `approvals` first.
    await builder.dropCollection('approvalActivities');
    await builder.dropCollection('approvalComments');
    await builder.dropCollection('approvals');
  },
  async down({ builder }) {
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
      collection.string('lifecycleDefinition', { length: 128, nullable: true });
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
      collection.belongsTo('ticket', 'tickets', {
        foreignKey: 'ticketId',
        targetKey: 'id',
      });
    });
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
});

export default migration;
