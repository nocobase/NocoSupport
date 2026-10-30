import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Tickets: the tag and sub-status dictionaries, the tickets with their tags, participants and timeline, the counter
// ticket numbers come from, and the tables @nocobase/lifecycle keeps: the transition log, the effect runs and the six
// collections its stored parameters live in. Every field is spelled out here; nothing is derived from the lifecycle
// definition, which keeps evolving after this migration has run.
const migration: MigrationDefinition = defineMigration({
  name: '202610300001_create_support_tickets',
  async up({ builder }) {
    // Tags, a settings dictionary. `color` is one of a fixed palette of names, never a color value.
    await builder.createCollection('tags', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('name', { length: 64, nullable: false });
      collection.string('color', {
        length: 16,
        nullable: false,
        defaultValue: 'gray',
      });
      collection.string('description', { length: 255, nullable: true });
      collection.integer('sort', { nullable: false, defaultValue: 0 });
      collection.boolean('enabled', { nullable: false, defaultValue: true });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.datetimeTz('updatedAt', { nullable: false });
      collection.integer('version', { nullable: false, defaultValue: 1 });
      collection.optimisticLock('version');
      collection.primary('id', { name: 'pk_tags' });
      collection.unique('name', { name: 'uq_tags_name' });
    });

    // The sub-statuses of each ticket status. A null `name` shows the translated built-in label of `key`.
    await builder.createCollection('ticketSubstatuses', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('status', { length: 16, nullable: false });
      collection.string('key', { length: 64, nullable: false });
      collection.string('name', { length: 64, nullable: true });
      collection.boolean('builtIn', { nullable: false, defaultValue: false });
      collection.boolean('isDefault', { nullable: false, defaultValue: false });
      collection.integer('sort', { nullable: false, defaultValue: 0 });
      collection.boolean('enabled', { nullable: false, defaultValue: true });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.datetimeTz('updatedAt', { nullable: false });
      collection.integer('version', { nullable: false, defaultValue: 1 });
      collection.optimisticLock('version');
      collection.primary('id', { name: 'pk_ticket_substatuses' });
      collection.unique('key', { name: 'uq_ticket_substatuses_key' });
      collection.index('status', { name: 'ix_ticket_substatuses_status' });
    });

    // Named counters, such as the next ticket number.
    await builder.createCollection('supportCounters', (collection) => {
      collection.string('key', { length: 64, nullable: false });
      collection.integer('value', { nullable: false, defaultValue: 0 });
      collection.primary('key', { name: 'pk_support_counters' });
    });

    // The status, statusChangedAt and lifecycleVersion fields belong to the `tickets` lifecycle: only its runtime
    // writes them. The SLA fields are derived from `slaPolicy`, the service's hours and the priority's targets as
    // they were when the ticket was created or its service or priority last changed.
    await builder.createCollection('tickets', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.integer('number', { nullable: false });
      collection.string('title', { length: 255, nullable: false });
      collection.text('description', { nullable: true });
      collection.string('companyId', { length: 36, nullable: false });
      collection.string('contactId', { length: 36, nullable: false });
      collection.string('serviceId', { length: 36, nullable: false });
      collection.string('source', {
        length: 16,
        nullable: false,
        defaultValue: 'manual',
      });
      collection.string('priority', {
        length: 16,
        nullable: false,
        defaultValue: 'normal',
      });
      collection.string('ownerId', { length: 64, nullable: true });
      collection.string('createdById', { length: 64, nullable: true });
      collection.string('status', { length: 16, nullable: false });
      collection.datetimeTz('statusChangedAt', { nullable: false });
      collection.integer('lifecycleVersion', {
        nullable: false,
        defaultValue: 0,
      });
      collection.string('substatusId', { length: 36, nullable: false });
      collection.datetimeTz('pausedUntil', { nullable: true });
      collection.datetimeTz('pausedAt', { nullable: true });
      collection.json('slaPolicy', { nullable: true });
      collection.datetimeTz('firstResponseDueAt', { nullable: true });
      collection.datetimeTz('firstRespondedAt', { nullable: true });
      collection.datetimeTz('nextResponseStartedAt', { nullable: true });
      collection.datetimeTz('nextResponseDueAt', { nullable: true });
      collection.datetimeTz('resolutionDueAt', { nullable: true });
      collection.datetimeTz('completedAt', { nullable: true });
      collection.integer('pausedMinutes', { nullable: false, defaultValue: 0 });
      collection.datetimeTz('slaWarnAt', { nullable: true });
      collection.datetimeTz('slaDueAt', { nullable: true });
      collection.boolean('slaBreached', {
        nullable: false,
        defaultValue: false,
      });
      collection.boolean('serviceNeedsChoice', {
        nullable: false,
        defaultValue: false,
      });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.datetimeTz('updatedAt', { nullable: false });
      collection.primary('id', { name: 'pk_tickets' });
      collection.unique('number', { name: 'uq_tickets_number' });
      collection.foreignKey('companyId', {
        references: { collection: 'companies', fields: ['id'] },
        name: 'fk_tickets_company',
      });
      collection.foreignKey('contactId', {
        references: { collection: 'contacts', fields: ['id'] },
        name: 'fk_tickets_contact',
      });
      collection.foreignKey('serviceId', {
        references: { collection: 'services', fields: ['id'] },
        name: 'fk_tickets_service',
      });
      collection.foreignKey('substatusId', {
        references: { collection: 'ticketSubstatuses', fields: ['id'] },
        name: 'fk_tickets_substatus',
      });
      collection.index(['status', 'statusChangedAt'], {
        name: 'ix_tickets_status_changed',
      });
      collection.index('companyId', { name: 'ix_tickets_company' });
      collection.index('contactId', { name: 'ix_tickets_contact' });
      collection.index('ownerId', { name: 'ix_tickets_owner' });
      collection.index('serviceId', { name: 'ix_tickets_service' });
      collection.index('substatusId', { name: 'ix_tickets_substatus' });
      collection.index('slaDueAt', { name: 'ix_tickets_sla_due' });
      collection.index('pausedUntil', { name: 'ix_tickets_paused_until' });
      collection.index('createdAt', { name: 'ix_tickets_created' });
      collection.index('updatedAt', { name: 'ix_tickets_updated' });
    });

    await builder.createCollection('ticketTags', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('ticketId', { length: 36, nullable: false });
      collection.string('tagId', { length: 36, nullable: false });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.primary('id', { name: 'pk_ticket_tags' });
      collection.unique(['ticketId', 'tagId'], { name: 'uq_ticket_tags_pair' });
      collection.foreignKey('ticketId', {
        references: { collection: 'tickets', fields: ['id'] },
        name: 'fk_ticket_tags_ticket',
      });
      collection.foreignKey('tagId', {
        references: { collection: 'tags', fields: ['id'] },
        name: 'fk_ticket_tags_tag',
      });
      collection.index('tagId', { name: 'ix_ticket_tags_tag' });
    });

    await builder.createCollection('ticketParticipants', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('ticketId', { length: 36, nullable: false });
      collection.string('userId', { length: 64, nullable: false });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.primary('id', { name: 'pk_ticket_participants' });
      collection.unique(['ticketId', 'userId'], {
        name: 'uq_ticket_participants_pair',
      });
      collection.foreignKey('ticketId', {
        references: { collection: 'tickets', fields: ['id'] },
        name: 'fk_ticket_participants_ticket',
      });
      collection.index('userId', { name: 'ix_ticket_participants_user' });
    });

    // A ticket's links to its tags and participants, so a list can filter on them without collecting ids first.
    await builder.alterCollection('tickets', (collection) => {
      collection.hasMany('tagLinks', 'ticketTags', {
        foreignKey: 'ticketId',
        sourceKey: 'id',
      });
      collection.hasMany('participantLinks', 'ticketParticipants', {
        foreignKey: 'ticketId',
        sourceKey: 'id',
      });
    });

    // The timeline, append-only. `changes` holds `[{ field, from, to }]` with ids and keys, never labels.
    await builder.createCollection('ticketEntries', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('ticketId', { length: 36, nullable: false });
      collection.datetimeTz('at', { nullable: false });
      collection.string('type', { length: 32, nullable: false });
      collection.string('actorType', { length: 16, nullable: false });
      collection.string('actorId', { length: 64, nullable: true });
      collection.text('content', { nullable: true });
      collection.string('action', { length: 64, nullable: true });
      collection.json('changes', { nullable: true });
      collection.boolean('customerVisible', {
        nullable: false,
        defaultValue: false,
      });
      collection.primary('id', { name: 'pk_ticket_entries' });
      collection.foreignKey('ticketId', {
        references: { collection: 'tickets', fields: ['id'] },
        name: 'fk_ticket_entries_ticket',
      });
      collection.index(['ticketId', 'at', 'id'], {
        name: 'ix_ticket_entries_timeline',
      });
    });

    // The lifecycle transition log, for every lifecycle of the application.
    await builder.createCollection('lifecycleTransitions', (collection) => {
      collection.bigInt('id').primary().autoIncrement().notNull();
      collection.string('lifecycle', { length: 64 }).notNull();
      collection.string('recordId', { length: 64 }).notNull();
      collection.string('transition', { length: 64 }).notNull();
      collection.string('from', { length: 64 }).nullable();
      collection.string('to', { length: 64 }).notNull();
      collection.string('actorId', { length: 64 }).notNull();
      collection.json('input').notNull();
      collection.datetimeTz('at').notNull();
      collection.integer('version').notNull();
      collection.string('requestId', { length: 255 }).nullable();
      collection.string('requestKey', { length: 255 }).notNull();
      collection.unique(['lifecycle', 'recordId', 'version'], {
        name: 'uq_lifecycle_transitions_version',
      });
      collection.unique(['lifecycle', 'recordId', 'requestKey'], {
        name: 'uq_lifecycle_transitions_request',
      });
      collection.index(['lifecycle', 'recordId', 'id'], {
        name: 'ix_lifecycle_transitions_record',
      });
    });

    // The effects transitions owe, run after commit.
    await builder.createCollection('lifecycleEffectRuns', (collection) => {
      collection.bigInt('id').primary().autoIncrement().notNull();
      collection.bigInt('transitionId').notNull();
      collection.string('lifecycle', { length: 64 }).notNull();
      collection.string('recordId', { length: 64 }).notNull();
      collection.string('effect', { length: 128 }).notNull();
      collection.boolean('stayBound').notNull();
      collection.string('status', { length: 16 }).notNull();
      collection.integer('attempts').notNull().defaultTo(0);
      collection.integer('maxAttempts').notNull().defaultTo(1);
      collection.json('result').nullable();
      collection.text('error').nullable();
      collection.datetimeTz('createdAt').notNull();
      collection.datetimeTz('updatedAt').notNull();
      collection.datetimeTz('claimedAt').nullable();
      collection.datetimeTz('runAfter').nullable();
      collection.json('continuation').nullable();
      collection.datetimeTz('continuationDueAt').nullable();
      collection.datetimeTz('continuationAbandonedAt').nullable();
      collection.index(['status', 'id'], {
        name: 'ix_lifecycle_effect_runs_status',
      });
      collection.index(['lifecycle', 'recordId', 'id'], {
        name: 'ix_lifecycle_effect_runs_record',
      });
      collection.index('continuationDueAt', {
        name: 'ix_lifecycle_effect_runs_due',
      });
      collection.index('continuationAbandonedAt', {
        name: 'ix_lifecycle_effect_runs_abandoned',
      });
    });

    // Stored lifecycle parameters: the current revision of each group, its immutable versions, reviewer selections,
    // the save requests already answered, record snapshots and the values each transition actually used.
    await builder.createCollection('lifecycleParameterHeads', (collection) => {
      collection.string('id', { length: 64 }).notNull();
      collection.string('scope', { length: 255 }).notNull();
      collection.string('groupKey', { length: 128 }).notNull();
      collection.string('status', { length: 16 }).notNull();
      collection.integer('revision').notNull();
      collection.primary('id', { name: 'pk_lifecycle_parameter_heads' });
      collection.unique(['scope', 'groupKey'], {
        name: 'uq_lifecycle_parameter_heads_group',
      });
    });
    await builder.createCollection('lifecycleParameterVersions', (collection) => {
      collection.string('id', { length: 64 }).notNull();
      collection.json('payload').notNull();
      collection.json('selectionCounts').notNull();
      collection.primary('id', { name: 'pk_lifecycle_parameter_versions' });
    });
    await builder.createCollection(
      'lifecycleParameterSelections',
      (collection) => {
        collection.string('id', { length: 64 }).notNull();
        collection.string('versionId', { length: 64 }).notNull();
        collection.string('ruleKey', { length: 128 }).notNull();
        collection.integer('group').notNull();
        collection.string('type', { length: 64 }).notNull();
        collection.string('referenceId', { length: 255 }).notNull();
        collection.primary('id', { name: 'pk_lifecycle_parameter_selections' });
        collection.index('versionId', {
          name: 'ix_lifecycle_parameter_selections_version',
        });
      },
    );
    await builder.createCollection('lifecycleParameterRequests', (collection) => {
      collection.string('id', { length: 64 }).notNull();
      collection.string('actorId', { length: 64 }).notNull();
      collection.text('fingerprint').notNull();
      collection.integer('revision').notNull();
      collection.primary('id', { name: 'pk_lifecycle_parameter_requests' });
    });
    await builder.createCollection(
      'lifecycleParameterSnapshots',
      (collection) => {
        collection.string('id', { length: 64 }).notNull();
        collection.json('payload').notNull();
        collection.primary('id', { name: 'pk_lifecycle_parameter_snapshots' });
      },
    );
    await builder.createCollection('lifecycleParameterUsages', (collection) => {
      collection.string('id', { length: 64 }).notNull();
      collection.json('payload').notNull();
      collection.string('recordKey', { length: 64 }).notNull();
      collection.datetimeTz('at').notNull();
      collection.primary('id', { name: 'pk_lifecycle_parameter_usages' });
      collection.index(['recordKey', 'at', 'id'], {
        name: 'ix_lifecycle_parameter_usages_record',
      });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('lifecycleParameterUsages');
    await builder.dropCollection('lifecycleParameterSnapshots');
    await builder.dropCollection('lifecycleParameterRequests');
    await builder.dropCollection('lifecycleParameterSelections');
    await builder.dropCollection('lifecycleParameterVersions');
    await builder.dropCollection('lifecycleParameterHeads');
    await builder.dropCollection('lifecycleEffectRuns');
    await builder.dropCollection('lifecycleTransitions');
    await builder.dropCollection('ticketEntries');
    await builder.alterCollection('tickets', (collection) => {
      collection.dropFields('tagLinks', 'participantLinks');
    });
    await builder.dropCollection('ticketParticipants');
    await builder.dropCollection('ticketTags');
    await builder.dropCollection('tickets');
    await builder.dropCollection('supportCounters');
    await builder.dropCollection('ticketSubstatuses');
    await builder.dropCollection('tags');
  },
});

export default migration;
