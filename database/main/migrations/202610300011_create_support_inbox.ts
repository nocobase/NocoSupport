import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The inbox's application side. `supportNotices` holds one row per fact the inbox tells a person ("Zhang San
// assigned NS-1024 to you"): written in the business transaction that made the fact, sent afterwards as an in-app
// notification of `@nocobase/app-plugin-notification-in-app`, and read back by the inbox as what the application
// knows about that notification (its type, subject, data and, for a decision, whether it still waits). The fact key
// is unique, so a fact recorded twice is sent once. `notificationPreferences` holds each person's choice of which
// notification types they receive; a person without a row receives every type. Every field is spelled out here.
const migration: MigrationDefinition = defineMigration({
  name: '202610300011_create_support_inbox',
  async up({ builder }) {
    await builder.createCollection('supportNotices', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('factKey', { length: 255, nullable: false });
      collection.string('userId', { length: 64, nullable: false });
      collection.string('kind', { length: 16, nullable: false });
      collection.string('type', { length: 64, nullable: false });
      collection.string('subjectType', { length: 32, nullable: true });
      collection.string('subjectId', { length: 64, nullable: true });
      collection.string('subjectLabel', { length: 255, nullable: true });
      collection.string('decisionKey', { length: 128, nullable: true });
      collection.json('data', { nullable: true });
      collection.string('title', { length: 255, nullable: false });
      collection.text('body', { nullable: false });
      collection.string('targetPath', { length: 255, nullable: true });
      // pending → sent, or skipped (turned off, or not a colleague any more), or failed after the last attempt.
      collection.string('status', { length: 16, nullable: false });
      collection.string('skipReason', { length: 32, nullable: true });
      collection.integer('attempts', { nullable: false, defaultValue: 0 });
      collection.string('lastError', { length: 255, nullable: true });
      collection.string('notificationId', { length: 64, nullable: true });
      collection.datetimeTz('sentAt', { nullable: true });
      collection.datetimeTz('resolvedAt', { nullable: true });
      collection.string('outcome', { length: 32, nullable: true });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.datetimeTz('updatedAt', { nullable: false });
      collection.primary('id', { name: 'pk_support_notices' });
      collection.unique('factKey', { name: 'uq_support_notices_fact' });
      collection.index('status', { name: 'ix_support_notices_status' });
      collection.index('userId', { name: 'ix_support_notices_user' });
      collection.index('notificationId', {
        name: 'ix_support_notices_notification',
      });
      collection.index('decisionKey', { name: 'ix_support_notices_decision' });
    });

    // The owner is authentication's `user.id`; no relation is declared, as for the other per-user tables.
    await builder.createCollection('notificationPreferences', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('userId', { length: 64, nullable: false });
      // `{ [type]: boolean }`; a type left out is on.
      collection.json('types', { nullable: false });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.datetimeTz('updatedAt', { nullable: false });
      collection.integer('version', { nullable: false, defaultValue: 1 });
      collection.optimisticLock('version');
      collection.primary('id', { name: 'pk_notification_preferences' });
      collection.unique('userId', { name: 'uq_notification_preferences_user' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('notificationPreferences');
    await builder.dropCollection('supportNotices');
  },
});

export default migration;
